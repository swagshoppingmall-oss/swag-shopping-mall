"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { addDoc, collection, deleteDoc, doc, getDoc, onSnapshot, orderBy, query, serverTimestamp, setDoc, updateDoc } from "firebase/firestore";
import { httpsCallable } from "firebase/functions";
import { BarChart3, Boxes, CalendarDays, CheckCircle2, Download, Eye, FileSpreadsheet, Mail, MapPin, PackageCheck, Pencil, Phone, Plus, Settings, ShoppingBag, Tags, TicketPercent, Trash2, UserRound, X } from "lucide-react";
import { useStore } from "@/components/store-provider";
import { auth, db, firebaseConfigured, functions } from "@/lib/firebase";
import type { Product, StoreOrder } from "@/lib/types";
import { formatPrice } from "@/lib/utils";

const blankProduct: Omit<Product, "id"> = { name: "", category: "Grocery", price: 0, mrp: 0, unit: "", stock: 0, rating: 0, reviews: 0, image: "", images: [], description: "", hasSizeOptions: false, sizeOptions: [], sizePrices: {}, sizeStocks: {}, tags: [], active: true };
type ProductForm = typeof blankProduct;

function isFashionCategory(category: string) {
  return /fashion|apparel|clothing|footwear|shoes/i.test(category);
}

function defaultSizeOptions(category: string) {
  return /footwear|shoes/i.test(category) ? ["6", "7", "8", "9", "10", "11"] : ["S", "M", "L", "XL", "XXL"];
}

function getOrderDate(order: StoreOrder) {
  const createdAt = order.createdAt;
  const date = createdAt instanceof Date
    ? createdAt
    : typeof createdAt === "string"
      ? new Date(createdAt)
      : createdAt?.toDate();
  return date && Number.isFinite(date.getTime()) ? date : null;
}

function localDateKey(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function csvCell(value: string | number) {
  const raw = String(value);
  const text = typeof value === "string" && /^[\s]*[=+\-@]/.test(raw) ? `'${raw}` : raw;
  return `"${text.replace(/"/g, '""')}"`;
}

function downloadDailyCsv(dateKey: string, orders: StoreOrder[]) {
  const columns = [
    "Order Date", "Order ID", "Customer", "Email", "Phone", "Delivery Address",
    "Items", "Subtotal (INR)", "Discount (INR)", "Delivery Fee (INR)", "Total (INR)",
    "Payment Method", "Payment ID", "Status",
  ];
  const rows = orders.map((order) => {
    const address = order.address;
    const amount = (paise: number) => (paise / 100).toFixed(2);
    const items = order.items.map((item) => `${item.quantity} x ${item.name}${item.option ? ` (${item.option})` : ""}`).join("; ");
    const addressText = address
      ? [address.line1, address.city, address.state, address.pincode].filter(Boolean).join(", ")
      : "";
    return [
      dateKey,
      order.id,
      address?.name ?? "",
      order.customerEmail ?? "",
      address?.phone ?? "",
      addressText,
      items,
      amount(order.subtotal ?? order.total),
      amount(order.discount ?? 0),
      amount(order.deliveryFee ?? 0),
      amount(order.total),
      order.payment?.method ?? "",
      order.payment?.paymentId ?? "",
      order.status,
    ].map(csvCell).join(",");
  });
  const csv = [columns.map(csvCell).join(","), ...rows].join("\r\n");
  const url = URL.createObjectURL(new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `swag-shopping-mall-orders-${dateKey}.csv`;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

type SizeVariantRow = { option: string; price: string; stock: string };
type AdminCoupon = { id: string; name: string; type: "percent"; value: number; minOrder: number; maxDiscount?: number; active: boolean };

function initialSizeVariants(product: Product | null, category: string): SizeVariantRow[] {
  const options = product?.sizeOptions?.length ? product.sizeOptions : defaultSizeOptions(category);
  return options.map((option) => ({
    option,
    price: product && (product.sizePrices?.[option] ?? product.price) > 0
      ? ((product.sizePrices?.[option] ?? product.price) / 100).toFixed(2)
      : "",
    stock: Number.isSafeInteger(product?.sizeStocks?.[option]) ? String(product?.sizeStocks?.[option]) : "",
  }));
}

export default function AdminPage() {
  const {
    user, isAdmin, products, categories, categoryImages, saveCategory, deleteCategory, orders: demoOrders, demoLoginEnabled,
    cashOnDeliveryEnabled, setCashOnDeliveryEnabled, deliveryChargesEnabled, setDeliveryChargesEnabled,
    saveDemoProduct, deleteDemoProduct, setDemoOrderStatus,
  } = useStore();
  const [liveOrders, setLiveOrders] = useState<StoreOrder[]>([]);
  const orders = demoLoginEnabled && user?.isDemo ? demoOrders : liveOrders;
  const [activeTab, setActiveTab] = useState<"overview" | "products" | "categories" | "orders" | "reports" | "coupons" | "settings">("overview");
  const [editing, setEditing] = useState<Product | null>(null);
  const [selectedOrder, setSelectedOrder] = useState<StoreOrder | null>(null);
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [settingsBusy, setSettingsBusy] = useState(false);
  const [categoryName, setCategoryName] = useState("");
  const [categoryImage, setCategoryImage] = useState("");
  const [editingCategory, setEditingCategory] = useState<string | null>(null);
  const [categoryBusy, setCategoryBusy] = useState(false);
  const [statusBusyId, setStatusBusyId] = useState<string | null>(null);
  const [liveCoupons, setLiveCoupons] = useState<AdminCoupon[]>([]);
  const [demoCoupons, setDemoCoupons] = useState<AdminCoupon[]>([]);
  const [couponCode, setCouponCode] = useState("");
  const [couponDiscount, setCouponDiscount] = useState("");
  const [couponMinimum, setCouponMinimum] = useState("");
  const [couponBusy, setCouponBusy] = useState(false);
  const coupons = demoLoginEnabled && user?.isDemo ? demoCoupons : liveCoupons;

  useEffect(() => {
    if (!isAdmin || !firebaseConfigured || user?.isDemo) return;
    return onSnapshot(query(collection(db, "orders"), orderBy("createdAt", "desc")), (snapshot) => {
      setLiveOrders(snapshot.docs.map((item) => ({ id: item.id, ...item.data() } as StoreOrder)));
    }, (cause) => setError(cause.message));
  }, [isAdmin, user]);

  useEffect(() => {
    if (!isAdmin) return;
    if (user?.isDemo && demoLoginEnabled) {
      try {
        const saved = localStorage.getItem("bazaar-demo-coupons");
        setDemoCoupons(saved ? JSON.parse(saved) as AdminCoupon[] : []);
      } catch {
        setError("Saved demo coupon data could not be loaded.");
      }
      return;
    }
    if (!firebaseConfigured) return;
    return onSnapshot(collection(db, "coupons"), (snapshot) => {
      setLiveCoupons(snapshot.docs.map((item) => ({
        id: item.id,
        ...item.data(),
      } as AdminCoupon)).sort((first, second) => first.id.localeCompare(second.id)));
    }, (cause) => setError(cause.message));
  }, [demoLoginEnabled, isAdmin, user]);

  const metrics = useMemo(() => {
    const paid = orders.filter((order) => order.status !== "cancelled");
    const revenue = paid.reduce((total, order) => total + order.total, 0);
    const deliveredItems = orders
      .filter((order) => order.status === "delivered")
      .reduce((total, order) => total + order.items.reduce((quantity, item) => quantity + item.quantity, 0), 0);
    const pendingItems = orders
      .filter((order) => order.status !== "delivered" && order.status !== "cancelled")
      .reduce((total, order) => total + order.items.reduce((quantity, item) => quantity + item.quantity, 0), 0);
    const sales = new Map<string, { name: string; quantity: number }>();
    const today = new Date();
    const weeklySales = Array.from({ length: 7 }, (_, index) => {
      const date = new Date(today);
      date.setDate(today.getDate() - (6 - index));
      return { date, key: localDateKey(date), revenue: 0 };
    });
    const weeklySalesByDate = new Map(weeklySales.map((day) => [day.key, day]));
    paid.forEach((order) => order.items.forEach((item) => {
      const previous = sales.get(item.productId) ?? { name: item.name, quantity: 0 };
      previous.quantity += item.quantity;
      sales.set(item.productId, previous);
    }));
    paid.forEach((order) => {
      const date = getOrderDate(order);
      const day = date && weeklySalesByDate.get(localDateKey(date));
      if (day) day.revenue += order.total;
    });
    return {
      revenue, orderCount: orders.length, deliveredItems, pendingItems,
      weeklyRevenue: weeklySales.reduce((total, day) => total + day.revenue, 0),
      weeklySales,
      topProducts: [...sales.values()].sort((a, b) => b.quantity - a.quantity).slice(0, 5),
    };
  }, [orders]);

  const dailyReports = useMemo(() => {
    const reports = new Map<string, { dateKey: string; orders: StoreOrder[]; revenue: number; items: number; delivered: number; cancelled: number }>();
    for (const order of orders) {
      const date = getOrderDate(order);
      if (!date) continue;
      const dateKey = localDateKey(date);
      let report = reports.get(dateKey);
      if (!report) {
        report = { dateKey, orders: [], revenue: 0, items: 0, delivered: 0, cancelled: 0 };
        reports.set(dateKey, report);
      }
      report.orders.push(order);
      if (order.status === "cancelled") report.cancelled += 1;
      else {
        report.revenue += order.total;
        report.items += order.items.reduce((quantity, item) => quantity + item.quantity, 0);
      }
      if (order.status === "delivered") report.delivered += 1;
    }

    const todayKey = localDateKey(new Date());
    if (!reports.has(todayKey)) reports.set(todayKey, {
      dateKey: todayKey, orders: [], revenue: 0, items: 0, delivered: 0, cancelled: 0,
    });
    return [...reports.values()].sort((first, second) => second.dateKey.localeCompare(first.dateKey));
  }, [orders]);

  async function saveProduct(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const form = new FormData(event.currentTarget);
    const hasSizeOptions = form.get("hasSizeOptions") === "true";
    const returnAvailable = form.get("returnAvailable") === "true";
    const returnDays = Number(form.get("returnDays"));
    const sizePricingText = String(form.get("sizePricing") ?? "");
    const sizePricingRows = hasSizeOptions ? sizePricingText.split("\n").filter((line) => line.trim()).map((line) => {
      const [rawOption = "", rawPrice = "", rawStock = "", ...extra] = line.split(":");
      const option = rawOption.trim();
      const priceText = rawPrice.trim();
      const stockText = rawStock.trim();
      const price = Number(priceText);
      const stock = stockText ? Number(stockText) : undefined;
      return {
        option, price, stock,
        hasStock: Boolean(stockText),
        valid: Boolean(option) && Boolean(priceText) && Number.isFinite(price) && price > 0 &&
          extra.length === 0 && (!stockText || (Number.isSafeInteger(stock) && stock! >= 0)),
      };
    }) : [];
    const options = sizePricingRows.map((row) => row.option);
    const hasSizeStock = sizePricingRows.some((row) => row.hasStock);
    if (hasSizeOptions && (!sizePricingRows.length ||
      sizePricingRows.some((row) => !row.valid) ||
      new Set(options).size !== options.length ||
      (hasSizeStock && sizePricingRows.some((row) => !row.hasStock)) ||
      (!editing && !hasSizeStock))) {
      setError("Enter each size once as “Size: price: quantity”, one per line (for example “M: 499: 100”).");
      setBusy(false);
      return;
    }
    if (returnAvailable && (!Number.isInteger(returnDays) || returnDays < 1)) {
      setError("Enter a whole number of at least 1 for the return window.");
      setBusy(false);
      return;
    }
    const sizePrices = Object.fromEntries(sizePricingRows.map(({ option, price }) => [option, Math.round(price * 100)]));
    const sizeStocks = hasSizeStock
      ? Object.fromEntries(sizePricingRows.map(({ option, stock }) => [option, stock!]))
      : undefined;
    const sellingPrice = Number(form.get("price"));
    if (!hasSizeOptions && (!Number.isFinite(sellingPrice) || sellingPrice <= 0)) {
      setError("Enter a selling price greater than zero.");
      setBusy(false);
      return;
    }
    const sellingPriceCents = hasSizeOptions
      ? Math.min(...Object.values(sizePrices))
      : Math.round(sellingPrice * 100);
    const product: ProductForm = {
      name: String(form.get("name")).trim(), category: String(form.get("category")),
      price: sellingPriceCents,
      mrp: Math.round(Number(form.get("mrp")) * 100),
      unit: String(form.get("unit")).trim(),
      stock: sizeStocks ? Object.values(sizeStocks).reduce((total, quantity) => total + quantity, 0) : Number(form.get("stock")),
      rating: Number(form.get("rating")),
      reviews: editing?.reviews ?? 0,
      image: String(form.get("image")).trim(),
      images: [...new Set(["image", "image2", "image3"].map((field) => String(form.get(field) ?? "").trim()).filter(Boolean))],
      description: String(form.get("description")).trim(),
      specifications: parseSpecifications(String(form.get("specifications") ?? "")),
      hasSizeOptions,
      sizeOptions: options,
      sizePrices,
      sizeStocks: sizeStocks ?? {},
      tags: String(form.get("tags")).split(",").map((tag) => tag.trim().toLowerCase()).filter(Boolean), active: true,
      returnAvailable,
      returnDays: returnAvailable ? returnDays : editing?.returnDays ?? 7,
    };
    const specificationsText = String(form.get("specifications") ?? "");
    if (specificationsText.split("\n").some((line) => {
      if (!line.trim()) return false;
      const separator = line.indexOf(":");
      return separator < 1 || !line.slice(0, separator).trim() || !line.slice(separator + 1).trim();
    })) {
      setError("Enter each specification as “Label: value”, one per line, with both fields filled in.");
      setBusy(false);
      return;
    }
    try {
      if (demoLoginEnabled && user?.isDemo) saveDemoProduct(product, editing?.id);
      else if (editing) await updateDoc(doc(db, "products", editing.id), { ...product, updatedAt: serverTimestamp() });
      else await addDoc(collection(db, "products"), { ...product, updatedAt: serverTimestamp() });
      setEditing(null);
      setAdding(false);
    } catch (cause) {
      setError(productWriteError(cause, "Product could not be saved."));
    } finally { setBusy(false); }
  }

  async function deleteProduct(product: Product) {
    if (!window.confirm(`Remove “${product.name}” from the catalog?`)) return;
    try {
      if (demoLoginEnabled && user?.isDemo) deleteDemoProduct(product.id);
      else await deleteDoc(doc(db, "products", product.id));
    }
    catch (cause) { setError(productWriteError(cause, "Product could not be removed.")); }
  }

  async function changeStatus(orderId: string, status: string) {
    setError("");
    setStatusBusyId(orderId);
    try {
      if (demoLoginEnabled && user?.isDemo) setDemoOrderStatus(orderId, status);
      else {
        const updateStatus = httpsCallable(functions, "updateOrderStatus");
        await updateStatus({ orderId, status });
      }
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Order status could not be updated."); }
    finally { setStatusBusyId(null); }
  }

  async function confirmDelivery(order: StoreOrder) {
    if (!window.confirm(`Confirm that order #${order.id.slice(-9).toUpperCase()} has been delivered?`)) return;
    await changeStatus(order.id, "delivered");
  }

  async function saveCoupon(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    const name = couponCode.trim();
    const id = name.toUpperCase();
    const value = Number(couponDiscount);
    const minOrder = Number(couponMinimum || 0);
    if (!/^[A-Z0-9_-]{1,40}$/.test(id)) {
      setError("Use 1–40 letters, numbers, hyphens, or underscores for the coupon code.");
      return;
    }
    if (!Number.isFinite(value) || value <= 0 || value > 100) {
      setError("Enter a discount percentage greater than 0 and no more than 100.");
      return;
    }
    if (!Number.isFinite(minOrder) || minOrder < 0) {
      setError("Enter a valid minimum purchase amount.");
      return;
    }

    setCouponBusy(true);
    try {
      const coupon: AdminCoupon = {
        id,
        name,
        type: "percent",
        value,
        minOrder: Math.round(minOrder * 100),
        active: true,
      };
      if (user?.isDemo && demoLoginEnabled) {
        const nextCoupons = [...demoCoupons.filter((item) => item.id !== id), coupon].sort((first, second) => first.id.localeCompare(second.id));
        localStorage.setItem("bazaar-demo-coupons", JSON.stringify(nextCoupons));
        setDemoCoupons(nextCoupons);
      } else {
        if (!firebaseConfigured) throw new Error("Connect Firebase before managing coupons.");
        await setDoc(doc(db, "coupons", id), {
          name,
          type: "percent",
          value,
          minOrder: coupon.minOrder,
          active: true,
          updatedAt: serverTimestamp(),
        });
      }
      setCouponCode("");
      setCouponDiscount("");
      setCouponMinimum("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Coupon could not be saved.");
    } finally {
      setCouponBusy(false);
    }
  }

  async function setCouponActive(coupon: AdminCoupon, active: boolean) {
    setError("");
    setCouponBusy(true);
    try {
      if (user?.isDemo && demoLoginEnabled) {
        const nextCoupons = demoCoupons.map((item) => item.id === coupon.id ? { ...item, active } : item);
        localStorage.setItem("bazaar-demo-coupons", JSON.stringify(nextCoupons));
        setDemoCoupons(nextCoupons);
      } else {
        await updateDoc(doc(db, "coupons", coupon.id), { active, updatedAt: serverTimestamp() });
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Coupon status could not be updated.");
    } finally {
      setCouponBusy(false);
    }
  }

  async function removeCoupon(coupon: AdminCoupon) {
    if (!window.confirm(`Delete coupon ${coupon.name || coupon.id}?`)) return;
    setError("");
    setCouponBusy(true);
    try {
      if (user?.isDemo && demoLoginEnabled) {
        const nextCoupons = demoCoupons.filter((item) => item.id !== coupon.id);
        localStorage.setItem("bazaar-demo-coupons", JSON.stringify(nextCoupons));
        setDemoCoupons(nextCoupons);
      } else {
        await deleteDoc(doc(db, "coupons", coupon.id));
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Coupon could not be deleted.");
    } finally {
      setCouponBusy(false);
    }
  }

  async function updateCashOnDelivery(enabled: boolean) {
    setError("");
    setSettingsBusy(true);
    try {
      await setCashOnDeliveryEnabled(enabled);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Payment settings could not be updated.");
    } finally {
      setSettingsBusy(false);
    }
  }

  async function updateDeliveryCharges(enabled: boolean) {
    setError("");
    setSettingsBusy(true);
    try {
      await setDeliveryChargesEnabled(enabled);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Delivery settings could not be updated.");
    } finally {
      setSettingsBusy(false);
    }
  }

  async function submitCategory(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setCategoryBusy(true);
    try {
      await saveCategory(categoryName, editingCategory ?? undefined, categoryImage);
      setCategoryName("");
      setCategoryImage("");
      setEditingCategory(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Category could not be saved.");
    } finally {
      setCategoryBusy(false);
    }
  }

  async function removeCategory(name: string) {
    if (!window.confirm(`Delete the “${name}” category?`)) return;
    setError("");
    setCategoryBusy(true);
    try {
      await deleteCategory(name);
      if (editingCategory === name) {
        setEditingCategory(null);
        setCategoryName("");
        setCategoryImage("");
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Category could not be deleted.");
    } finally {
      setCategoryBusy(false);
    }
  }

  if (!user || !isAdmin) return <div className="shell page-shell"><div className="empty-state"><span className="admin-lock">✳</span><h2>Admin studio.</h2><p>{!user ? "Sign in with an administrator account to manage Swag Shopping Mall." : "This account doesn't have administrator access."}</p><Link href={!user ? "/login" : "/"} className="button button-dark">{!user ? "Sign in" : "Back to shop"}</Link></div></div>;
  const tabs = ["overview", "products", "categories", "orders", "reports", "coupons", "settings"] as const;
  return <div className="admin-shell"><aside className="admin-sidebar"><Link href="/" className="brand"><span className="brand-mark">S</span><span>Swag Shopping Mall</span></Link><span className="admin-eyebrow">ADMIN STUDIO</span>{tabs.map((tab) => <button key={tab} type="button" aria-pressed={activeTab === tab} className={`admin-nav ${activeTab === tab ? "active" : ""}`} onClick={() => setActiveTab(tab)}>{tab === "overview" ? <BarChart3 size={18} /> : tab === "products" ? <Boxes size={18} /> : tab === "orders" ? <ShoppingBag size={18} /> : tab === "categories" ? <Tags size={18} /> : tab === "reports" ? <FileSpreadsheet size={18} /> : tab === "coupons" ? <TicketPercent size={18} /> : <Settings size={18} />}{tab[0].toUpperCase() + tab.slice(1)}</button>)}<Link href="/" className="admin-back">← Back to storefront</Link></aside>
    <main className="admin-main"><div className="admin-topbar"><div><span className="eyebrow">{activeTab === "reports" ? "SALES, ORGANIZED BY ORDER DATE" : activeTab === "coupons" ? "OFFERS FOR YOUR CUSTOMERS" : "YOUR SWAG SHOPPING MALL, AT A GLANCE"}</span><h1>{activeTab === "overview" ? "A good day to grow." : activeTab === "products" ? "Your shelves." : activeTab === "orders" ? "The journey home." : activeTab === "categories" ? "Your collections." : activeTab === "reports" ? "Daily reports." : activeTab === "coupons" ? "Coupons & offers." : "Store settings."}</h1></div><span className="admin-user"><span className="admin-avatar">{(user.displayName ?? user.email ?? "A")[0].toUpperCase()}</span>{user.displayName ?? user.email}</span></div>
      {demoLoginEnabled && user.isDemo && <div className="demo-catalog-note"><span>✦</span><p><strong>Demo admin workspace.</strong> Product, coupon, and order changes are saved only in this browser.</p></div>}
      {error && <p className="form-error admin-error">{error}</p>}
      {activeTab === "overview" && <><div className="metric-grid"><Metric icon={<BarChart3 />} label="Total revenue" value={formatPrice(metrics.revenue)} note="From confirmed orders" /><DeliveryMetric delivered={metrics.deliveredItems} pending={metrics.pendingItems} activeOrders={orders.filter((order) => order.status !== "delivered" && order.status !== "cancelled").length} /><Metric icon={<PackageCheck />} label="Items listed" value={String(products.length)} note={`${products.filter((product) => product.stock < 10).length} running low`} /><Metric icon={<BarChart3 />} label="Sales · last 7 days" value={formatPrice(metrics.weeklyRevenue)} note="Rolling seven-day revenue" /></div>
        <div className="admin-panels"><section className="admin-panel"><div className="panel-heading"><div><span className="eyebrow">ON THE MOVE</span><h2>Recent orders</h2></div><button onClick={() => setActiveTab("orders")} className="text-link">See all →</button></div>{orders.slice(0, 5).length ? orders.slice(0, 5).map((order) => <div className="recent-order" key={order.id}><span className="recent-order-icon"><ShoppingBag size={16} /></span><span><strong>{order.address?.name ?? "Customer"}</strong><small>#{order.id.slice(-8).toUpperCase()} · {order.items.length} items</small></span><b>{formatPrice(order.total)}</b><span className={`order-status status-${order.status}`}>{order.status}</span></div>) : <p className="admin-empty">Your first order is just around the corner.</p>}</section><section className="admin-panel"><div className="panel-heading"><div><span className="eyebrow">CUSTOMER FAVOURITES</span><h2>Top-selling products</h2></div></div>{metrics.topProducts.length ? metrics.topProducts.map((item, index) => <div className="top-product" key={item.name}><span className="top-rank">0{index + 1}</span><strong>{item.name}</strong><span>{item.quantity} sold</span></div>) : <p className="admin-empty">The bestsellers will show up after your first sale.</p>}</section></div>
        <section className="admin-panel sales-panel"><div className="panel-heading"><div><span className="eyebrow">A WEEK IN THE MAKING</span><h2>Revenue, day by day</h2></div><strong>{formatPrice(metrics.weeklyRevenue)}</strong></div><div className="sales-chart">{metrics.weeklySales.map((day) => { const peak = Math.max(...metrics.weeklySales.map((item) => item.revenue), 1); return <div className="sales-day" key={day.key}><span>{day.revenue ? formatPrice(day.revenue) : "—"}</span><div className="sales-bar-track"><i style={{ height: `${Math.max(day.revenue ? day.revenue / peak * 100 : 0, 3)}%` }} /></div><small>{day.date.toLocaleDateString("en-IN", { weekday: "short" })}</small></div>; })}</div></section></>}
      {activeTab === "products" && (
        <section className="admin-panel admin-table-panel">
          <div className="panel-heading">
            <div><span className="eyebrow">THE GOOD STUFF</span><h2>{products.length} products on the shelf</h2></div>
            <button className="button button-dark admin-add" onClick={() => { setEditing(null); setAdding(true); }}><Plus size={16} /> Add product</button>
          </div>
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead><tr><th>Product</th><th>Category</th><th>Size options</th><th>Price</th><th>Stock</th><th>Actions</th></tr></thead>
              <tbody>{products.map((product) => (
                <tr key={product.id}>
                  <td><span className="table-product"><img src={product.image} alt="" /><span><strong>{product.name}</strong><small>{product.unit}</small></span></span></td>
                  <td>{product.category}</td>
                  <td className="admin-size-options-cell">
                    {product.hasSizeOptions ? (
                      <div className="admin-size-options" role="group" aria-label={`Size options: ${product.sizeOptions?.join(", ") ?? ""}`}>
                        <span className="admin-size-options-enabled">Enabled</span>
                        <span className="admin-size-option-list" role="list">
                          {product.sizeOptions?.map((option) => <span className="admin-size-option" role="listitem" key={option}>{option}</span>)}
                        </span>
                      </div>
                    ) : <span className="admin-size-options-disabled">Disabled</span>}
                  </td>
                  <td>{formatPrice(product.price)}</td>
                  <td><span className={product.stock < 10 ? "low-stock" : ""}>{product.stock} units</span></td>
                  <td><span className="table-actions"><button onClick={() => { setEditing(product); setAdding(true); }} aria-label={`Edit ${product.name}`}><Pencil size={16} /></button><button onClick={() => deleteProduct(product)} aria-label={`Delete ${product.name}`}><Trash2 size={16} /></button></span></td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        </section>
      )}
      {activeTab === "categories" && <section className="admin-panel">
        <div className="panel-heading"><div><span className="eyebrow">ORGANIZE THE SHOP</span><h2>Product categories</h2></div></div>
        <form className="category-admin-form" onSubmit={submitCategory}>
          <label>{editingCategory ? "Update category name" : "New category"}<input value={categoryName} maxLength={40} required placeholder="e.g. Personal Care" onChange={(event) => setCategoryName(event.target.value)} /></label>
          <label className="category-image-field">Category image URL <span>Optional</span><input type="url" value={categoryImage} placeholder="https://..." onChange={(event) => setCategoryImage(event.target.value)} /></label>
          {categoryImage && <img className="category-image-preview" src={categoryImage} alt="Category preview" />}
          <button className="button button-dark" disabled={categoryBusy || !categoryName.trim()}>{categoryBusy ? "Saving..." : editingCategory ? "Save changes" : <><Plus size={15} /> Add category</>}</button>
          {editingCategory && <button type="button" className="button button-outline" disabled={categoryBusy} onClick={() => { setEditingCategory(null); setCategoryName(""); setCategoryImage(""); }}>Cancel</button>}
        </form>
        <div className="category-admin-list">{categories.map((name) => <div className="category-admin-row" key={name}>
          <span className="category-admin-info">{categoryImages[name] ? <img src={categoryImages[name]} alt="" /> : <span className="category-admin-placeholder"><Tags size={17} /></span>}<span><strong>{name}</strong><small>{products.filter((product) => product.category === name).length} products</small></span></span>
          <span className="table-actions"><button disabled={categoryBusy} aria-label={`Edit ${name}`} onClick={() => { setEditingCategory(name); setCategoryName(name); setCategoryImage(categoryImages[name] ?? ""); }}><Pencil size={16} /></button><button disabled={categoryBusy} aria-label={`Delete ${name}`} onClick={() => removeCategory(name)}><Trash2 size={16} /></button></span>
        </div>)}</div>
      </section>}
      {activeTab === "orders" && <section className="admin-panel admin-table-panel"><div className="panel-heading"><div><span className="eyebrow">CUSTOMER ORDERS</span><h2>{orders.length} orders</h2></div></div><div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>Order / customer</th><th>Items</th><th>Order total</th><th>Status</th><th>Manage</th></tr></thead><tbody>{orders.map((order) => <tr key={order.id}><td><span className="table-customer"><strong>{order.address?.name ?? "Customer"}</strong><small>#{order.id.slice(-9).toUpperCase()} · {order.address?.city}</small></span></td><td>{order.items.map((item) => `${item.quantity} × ${item.name}${item.option ? ` · Size ${item.option}` : ""}`).join(", ")}</td><td>{formatPrice(order.total)}</td><td><span className={`order-status status-${order.status}`}>{order.status}</span></td><td><span className="order-manage"><button className="customer-details-button" onClick={() => setSelectedOrder(order)}><Eye size={14} /> Customer details</button><select className="status-select" aria-label="Update order status" value={order.status} disabled={statusBusyId !== null} onChange={(event) => changeStatus(order.id, event.target.value)}>{["confirmed", "processing", "shipped", "delivered", "cancelled"].map((status) => <option key={status}>{status}</option>)}</select>{order.status !== "delivered" && order.status !== "cancelled" && <button type="button" className="confirm-delivery-button" disabled={statusBusyId !== null} onClick={() => confirmDelivery(order)}><CheckCircle2 size={14} /> {statusBusyId === order.id ? "Updating..." : "Confirm delivered"}</button>}</span></td></tr>)}</tbody></table></div></section>}
      {activeTab === "reports" && <section className="admin-panel admin-table-panel daily-reports-panel">
        <div className="panel-heading">
          <div><span className="eyebrow">ORDER-DATE SUMMARY</span><h2>{dailyReports.length} daily reports</h2><p>Revenue excludes cancelled orders. Export any date as a CSV spreadsheet.</p></div>
          <span className="daily-report-count"><FileSpreadsheet size={16} /> {orders.length} total orders</span>
        </div>
        <div className="admin-table-wrap">
          <table className="admin-table daily-reports-table">
            <thead><tr><th>Order date</th><th>Orders</th><th>Items sold</th><th>Revenue</th><th>Delivered</th><th>Cancelled</th><th>Export</th></tr></thead>
            <tbody>{dailyReports.map((report) => (
              <tr key={report.dateKey}>
                <td><strong className="daily-report-date">{new Date(`${report.dateKey}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}</strong>{report.dateKey === localDateKey(new Date()) && <small className="daily-report-today">Today</small>}</td>
                <td>{report.orders.length}</td>
                <td>{report.items}</td>
                <td><strong>{formatPrice(report.revenue)}</strong></td>
                <td><span className="report-status-good">{report.delivered}</span></td>
                <td><span className={report.cancelled ? "report-status-cancelled" : ""}>{report.cancelled}</span></td>
                <td><button type="button" className="daily-report-export" disabled={!report.orders.length} onClick={() => downloadDailyCsv(report.dateKey, report.orders)}><Download size={14} /> Export CSV</button></td>
              </tr>
            ))}</tbody>
          </table>
        </div>
        <p className="daily-report-footnote">Each export includes order IDs, customer and delivery details, item quantities, payment references, status, and INR totals for that date.</p>
      </section>}
      {activeTab === "coupons" && <section className="admin-panel admin-coupons-panel">
        <div className="panel-heading"><div><span className="eyebrow">DISCOUNT MANAGEMENT</span><h2>Create a coupon</h2><p>Customers can use the code on purchases at or above the minimum amount.</p></div></div>
        <form className="coupon-admin-form" onSubmit={saveCoupon}>
          <label>Coupon name / code<input required maxLength={40} pattern="[A-Za-z0-9_-]+" value={couponCode} placeholder="e.g. Swag10" onChange={(event) => setCouponCode(event.target.value)} /></label>
          <label>Discount (%)<input required type="number" min="0.01" max="100" step="0.01" value={couponDiscount} placeholder="10" onChange={(event) => setCouponDiscount(event.target.value)} /></label>
          <label>Minimum purchase (₹)<input required type="number" min="0" step="0.01" value={couponMinimum} placeholder="1000" onChange={(event) => setCouponMinimum(event.target.value)} /></label>
          <button className="button button-dark" disabled={couponBusy}>{couponBusy ? "Saving..." : <><Plus size={15} /> Save coupon</>}</button>
        </form>
        <div className="coupon-admin-list">
          <div className="coupon-admin-list-heading"><h3>Saved coupons</h3><span>{coupons.length} total</span></div>
          {coupons.length ? coupons.map((coupon) => <article className={`coupon-admin-row ${coupon.active ? "" : "inactive"}`} key={coupon.id}>
            <div className="coupon-admin-code"><span className="coupon-admin-icon"><TicketPercent size={17} /></span><span><strong>{coupon.name || coupon.id}</strong><small>{coupon.active ? "Active" : "Paused"} · {coupon.id}</small></span></div>
            <div className="coupon-admin-value"><strong>{coupon.value}% off</strong><small>Minimum {formatPrice(coupon.minOrder)}</small></div>
            <div className="coupon-admin-actions">
              <button type="button" className="coupon-toggle-button" disabled={couponBusy} onClick={() => setCouponActive(coupon, !coupon.active)}>{coupon.active ? "Pause" : "Activate"}</button>
              <button type="button" className="coupon-delete-button" disabled={couponBusy} aria-label={`Delete ${coupon.name || coupon.id}`} onClick={() => removeCoupon(coupon)}><Trash2 size={15} /></button>
            </div>
          </article>) : <p className="admin-empty">No custom coupons yet. Create one above to make an offer available at checkout.</p>}
        </div>
      </section>}
      {activeTab === "settings" && <section className="admin-panel"><div className="panel-heading"><div><span className="eyebrow">CHECKOUT OPTIONS</span><h2>Payment and delivery</h2></div></div><div className="payment-setting"><div><strong>Cash on delivery</strong><p>Allow customers to pay in cash when their order is delivered.</p><small>Status: {cashOnDeliveryEnabled ? "Enabled" : "Disabled"}</small></div><button type="button" className={`payment-setting-toggle ${cashOnDeliveryEnabled ? "enabled" : ""}`} role="switch" aria-checked={cashOnDeliveryEnabled} aria-label="Enable cash on delivery" disabled={settingsBusy} onClick={() => updateCashOnDelivery(!cashOnDeliveryEnabled)}><span /></button></div><div className="payment-setting"><div><strong>Delivery charges</strong><p>When enabled, charge ₹70 on orders below ₹999. Orders of ₹999 or more remain free. Turn this off to make delivery free for all orders.</p><small>Status: {deliveryChargesEnabled ? "Enabled" : "Disabled"}</small></div><button type="button" className={`payment-setting-toggle ${deliveryChargesEnabled ? "enabled" : ""}`} role="switch" aria-checked={deliveryChargesEnabled} aria-label="Enable delivery charges" disabled={settingsBusy} onClick={() => updateDeliveryCharges(!deliveryChargesEnabled)}><span /></button></div></section>}
    </main>
    {adding && <ProductModal product={editing} categories={categories} busy={busy} onClose={() => { setAdding(false); setEditing(null); }} onSubmit={saveProduct} />}
    {selectedOrder && <CustomerDetailsModal order={selectedOrder} onClose={() => setSelectedOrder(null)} />}
  </div>;
}

function productWriteError(cause: unknown, fallback: string) {
  if (
    typeof cause === "object" &&
    cause !== null &&
    "code" in cause &&
    cause.code === "permission-denied"
  ) {
    return "Firestore denied this request. Deploy firestore.rules and confirm this account has the admin claim; sign out and back in after setting the claim.";
  }
  return cause instanceof Error ? cause.message : fallback;
}

function parseSpecifications(value: string): Record<string, string> {
  return Object.fromEntries(value.split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const separator = line.indexOf(":");
      return [line.slice(0, separator).trim(), line.slice(separator + 1).trim()];
    }));
}

function Metric({ icon, label, value, note }: { icon: React.ReactNode; label: string; value: string; note: string }) {
  return <article className="metric-card"><div className="metric-icon">{icon}</div><span>{label}</span><strong>{value}</strong><small>{note}</small></article>;
}

function DeliveryMetric({ delivered, pending, activeOrders }: { delivered: number; pending: number; activeOrders: number }) {
  return <article className="metric-card delivery-metric-card">
    <div className="metric-icon"><PackageCheck size={16} /></div>
    <span>Delivery progress</span>
    <div className="delivery-metric-counts">
      <div><strong>{delivered}</strong><small>Items delivered</small></div>
      <div><strong>{pending}</strong><small>Items pending</small></div>
    </div>
    <small>{activeOrders} active {activeOrders === 1 ? "order" : "orders"} · cancelled excluded</small>
  </article>;
}

function ProductModal({ product, categories, busy, onClose, onSubmit }: { product: Product | null; categories: string[]; busy: boolean; onClose: () => void; onSubmit: (event: FormEvent<HTMLFormElement>) => void }) {
  const initialCategory = product?.category ?? categories[0] ?? "Grocery";
  const [category, setCategory] = useState(initialCategory);
  const [hasSizeOptions, setHasSizeOptions] = useState(product?.hasSizeOptions ?? isFashionCategory(initialCategory));
  const [sizeVariants, setSizeVariants] = useState(() => initialSizeVariants(product, initialCategory));
  const [returnAvailable, setReturnAvailable] = useState(product?.returnAvailable !== false);
  const sizePricingValue = sizeVariants.map(({ option, price, stock }) => `${option}: ${price}: ${stock}`).join("\n");
  const lowestVariantPrice = sizeVariants.reduce((lowest, row) => {
    const price = Number(row.price);
    return Number.isFinite(price) && price > 0 ? Math.min(lowest, price) : lowest;
  }, Number.POSITIVE_INFINITY);
  const variantStockTotal = sizeVariants.reduce((total, row) => total + (row.stock === "" ? 0 : Number(row.stock) || 0), 0);
  const allVariantStocksEntered = sizeVariants.length > 0 && sizeVariants.every((row) => row.stock !== "");
  return <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <form className="product-modal" onSubmit={onSubmit}>
      <div className="modal-heading"><div><span className="eyebrow">PRODUCT CATALOG</span><h2>{product ? "Update product" : "Add a product"}</h2><p>Enter the product details below. Fields marked required must be filled in.</p></div><button type="button" onClick={onClose} aria-label="Close"><X size={19} /></button></div>
      <div className="product-form-content">
        <section className="product-form-section">
          <div className="product-form-section-heading"><span>1</span><div><h3>Product details</h3><p>What are you selling?</p></div></div>
          <div className="form-grid">
            <label className="field-wide"><span className="product-field-label">Product name <span className="required-mark">Required</span></span><input name="name" required placeholder="e.g. Cotton T-shirt" defaultValue={product?.name ?? ""} /></label>
            <label><span className="product-field-label">Category <span className="required-mark">Required</span></span><select name="category" value={category} onChange={(event) => {
              const nextCategory = event.target.value;
              setCategory(nextCategory);
              if (!product && isFashionCategory(nextCategory)) setHasSizeOptions(true);
              if (!product) setSizeVariants(initialSizeVariants(null, nextCategory));
            }} required>{categories.map((item) => <option key={item}>{item}</option>)}</select></label>
            <label><span className="product-field-label">Pack / unit <span className="required-mark">Required</span></span><input name="unit" required placeholder="e.g. 1 kg or 1 piece" defaultValue={product?.unit ?? ""} /></label>
            <label className="field-wide">Description <span className="required-mark">Required</span><textarea name="description" rows={3} required placeholder="Describe the product, its material, fit, or key benefits." defaultValue={product?.description ?? ""} /></label>
          </div>
        </section>

        <section className="product-form-section">
          <div className="product-form-section-heading"><span>2</span><div><h3>Price and inventory</h3><p>Set the selling price and how many pieces are available.</p></div></div>
          <div className="form-grid">
            {hasSizeOptions
              ? <div className="field-wide product-starting-price"><span>Starting price</span><strong>{Number.isFinite(lowestVariantPrice) ? formatPrice(Math.round(lowestVariantPrice * 100)) : "Add variant prices below"}</strong><small>Customers see the lowest size price as the starting price.</small><input type="hidden" name="price" value={Number.isFinite(lowestVariantPrice) ? lowestVariantPrice : 0} /></div>
              : <label><span className="product-field-label">Selling price (₹) <span className="required-mark">Required</span></span><input name="price" type="number" min="0.01" step="0.01" required defaultValue={product ? (product.price / 100).toFixed(2) : ""} placeholder="e.g. 499" /></label>}
            <label><span className="product-field-label">Original price (₹) <span className="required-mark">Required</span></span><input name="mrp" type="number" min="1" step="0.01" required defaultValue={product ? product.mrp / 100 : ""} placeholder="e.g. 699" /></label>
            <label><span className="product-field-label">{hasSizeOptions ? "Total stock" : "Stock quantity"} <span className="required-mark">Required</span></span>{hasSizeOptions ? <input name="stock" type="number" min="0" required readOnly value={allVariantStocksEntered ? variantStockTotal : product?.stock ?? 0} /> : <input name="stock" type="number" min="0" required defaultValue={product?.stock ?? 0} />}<small>{hasSizeOptions ? "Automatically calculated from the variant quantities below." : "Total pieces currently available."}</small></label>
            <label>Rating (0–5)<input name="rating" type="number" min="0" max="5" step="0.1" defaultValue={product?.rating ?? 0} /><small>Optional. Leave at 0 for a new product.</small></label>
          </div>
        </section>

        <section className="product-form-section">
          <div className="product-form-section-heading"><span>3</span><div><h3>Product photos</h3><p>Add one main photo, with up to two extra views.</p></div></div>
          <div className="admin-product-images">
            <label><span className="product-field-label">Main image URL <span className="required-mark">Required</span></span><input name="image" type="url" required placeholder="https://..." defaultValue={product?.images?.[0] ?? product?.image ?? ""} /></label>
            <label>Second image URL <span>Optional</span><input name="image2" type="url" placeholder="https://..." defaultValue={product?.images?.[1] ?? ""} /></label>
            <label>Third image URL <span>Optional</span><input name="image3" type="url" placeholder="https://..." defaultValue={product?.images?.[2] ?? ""} /></label>
          </div>
        </section>

        <section className="product-form-section">
          <div className="product-form-section-heading"><span>4</span><div><h3>Sizes and variants</h3><p>Only switch this on if customers need to choose a size or option.</p></div></div>
          <label className="field-wide size-options-toggle">
            <input type="checkbox" name="hasSizeOptions" value="true" checked={hasSizeOptions} onChange={(event) => setHasSizeOptions(event.target.checked)} />
            <span><strong>Customers choose a size or option</strong><small>Use for apparel, footwear, or products with different variants.</small></span>
          </label>
          {hasSizeOptions && <div className="field-wide variant-editor">
            <div className="variant-editor-heading"><strong>Variant list</strong><span>Set the size, price and available quantity for each row.</span></div>
            <div className="variant-table-head"><span>Size / option</span><span>Price (₹)</span><span>Quantity</span><span aria-hidden="true" /></div>
            {sizeVariants.map((row, index) => <div className="variant-row" key={`variant-${index}`}>
              <label><span className="visually-hidden">Size or option {index + 1}</span><input aria-label={`Size or option ${index + 1}`} value={row.option} onChange={(event) => setSizeVariants((current) => current.map((item, rowIndex) => rowIndex === index ? { ...item, option: event.target.value } : item))} placeholder="e.g. S" /></label>
              <label><span className="visually-hidden">Price in rupees for {row.option || `option ${index + 1}`}</span><input aria-label={`Price in rupees for ${row.option || `option ${index + 1}`}`} type="number" min="0.01" step="0.01" value={row.price} onChange={(event) => setSizeVariants((current) => current.map((item, rowIndex) => rowIndex === index ? { ...item, price: event.target.value } : item))} placeholder="e.g. 300" /></label>
              <label><span className="visually-hidden">Available quantity for {row.option || `option ${index + 1}`}</span><input aria-label={`Available quantity for ${row.option || `option ${index + 1}`}`} type="number" min="0" step="1" value={row.stock} onChange={(event) => setSizeVariants((current) => current.map((item, rowIndex) => rowIndex === index ? { ...item, stock: event.target.value } : item))} placeholder="e.g. 100" /></label>
              <button type="button" className="variant-remove" aria-label={`Remove ${row.option || `option ${index + 1}`}`} disabled={sizeVariants.length < 2} onClick={() => setSizeVariants((current) => current.filter((_, rowIndex) => rowIndex !== index))}><X size={16} /></button>
            </div>)}
            <input type="hidden" name="sizePricing" value={sizePricingValue} />
            <div className="variant-editor-footer"><button type="button" className="variant-add" onClick={() => setSizeVariants((current) => [...current, { option: "", price: "", stock: "" }])}><Plus size={15} /> Add size / option</button><span>{allVariantStocksEntered ? `${variantStockTotal} total pieces` : product ? "Per-size quantities incomplete" : "Enter a quantity for every size"}</span></div>
            <p className="variant-help">Fill in all three fields for every row. Example: <strong>S</strong> · <strong>300</strong> · <strong>100</strong> means size S costs ₹300 and has 100 pieces.</p>
          </div>}
        </section>

        <section className="product-form-section">
          <div className="product-form-section-heading"><span>5</span><div><h3>Returns and extra details</h3><p>Optional information to help customers decide.</p></div></div>
          <div className="form-grid">
            <label className="field-wide size-options-toggle">
              <input type="checkbox" name="returnAvailable" value="true" checked={returnAvailable} onChange={(event) => setReturnAvailable(event.target.checked)} />
              <span><strong>Returns available</strong><small>Allow customers to return this product within a set number of days.</small></span>
            </label>
            {returnAvailable && <label>Return window (days)<input name="returnDays" type="number" min="1" step="1" required defaultValue={product?.returnDays ?? 7} /></label>}
            <label className="field-wide">Product specifications<textarea name="specifications" rows={3} placeholder={"Material: 100% cotton\nCare: Machine washable"} defaultValue={Object.entries(product?.specifications ?? {}).map(([label, value]) => `${label}: ${value}`).join("\n")} /><small>Optional. One detail per line, like “Material: 100% cotton”.</small></label>
            <label className="field-wide">Tags<input name="tags" placeholder="e.g. popular, organic (separate with commas)" defaultValue={product?.tags?.join(", ") ?? ""} /><small>Optional. Helps organize and feature products.</small></label>
          </div>
        </section>
      </div>
      <div className="modal-actions"><button type="button" className="button button-outline" onClick={onClose}>Cancel</button><button className="button button-dark" disabled={busy}>{busy ? "Saving product..." : product ? "Save product" : "Add product"}</button></div>
    </form>
  </div>;
}

function CustomerDetailsModal({ order, onClose }: { order: StoreOrder; onClose: () => void }) {
  const [customerEmail, setCustomerEmail] = useState(order.customerEmail ?? "");
  const [customerDateOfBirth, setCustomerDateOfBirth] = useState("");
  const [profileError, setProfileError] = useState("");
  const [profileLoaded, setProfileLoaded] = useState(false);
  useEffect(() => {
    if (profileLoaded || !firebaseConfigured || order.userId.startsWith("bazaar-demo-")) return;
    let active = true;
    getDoc(doc(db, "users", order.userId)).then((snapshot) => {
      if (active && snapshot.exists()) {
        const profile = snapshot.data();
        if (!order.customerEmail && typeof profile.email === "string") setCustomerEmail(profile.email);
        if (typeof profile.dateOfBirth === "string") setCustomerDateOfBirth(profile.dateOfBirth);
      }
      if (active) setProfileLoaded(true);
    }).catch((cause: unknown) => {
      if (active) {
        setProfileError(cause instanceof Error ? cause.message : "Could not load the customer profile.");
        setProfileLoaded(true);
      }
    });
    return () => { active = false; };
  }, [order.customerEmail, order.userId, profileLoaded]);
  const formattedDateOfBirth = customerDateOfBirth
    ? (() => {
        const date = new Date(`${customerDateOfBirth}T00:00:00`);
        return Number.isFinite(date.getTime())
          ? date.toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" })
          : "Not provided";
      })()
    : profileError ? "Could not load customer profile" : profileLoaded ? "Not provided" : "Loading…";
  return <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <section className="customer-details-modal" role="dialog" aria-modal="true" aria-labelledby="customer-details-title">
      <div className="modal-heading"><div><span className="eyebrow">ORDER #{order.id.slice(-9).toUpperCase()}</span><h2 id="customer-details-title">Customer details</h2></div><button type="button" onClick={onClose} aria-label="Close customer details"><X size={19} /></button></div>
      <div className="customer-profile-card"><span className="customer-profile-avatar"><UserRound size={22} /></span><span><strong>{order.address?.name || "Name not provided"}</strong><small>Customer account · {order.userId}</small></span></div>
      <div className="customer-details-grid">
        <CustomerDetail icon={<Mail size={16} />} label="Email address" value={customerEmail || (profileError ? "Could not load customer email" : profileLoaded ? "Not available for this order" : "Loading…")} />
        <CustomerDetail icon={<CalendarDays size={16} />} label="Date of birth" value={formattedDateOfBirth} />
        <CustomerDetail icon={<Phone size={16} />} label="Phone number" value={order.address?.phone || "Not provided"} />
        <CustomerDetail icon={<MapPin size={16} />} label="Delivery address" value={[order.address?.line1, order.address?.city, order.address?.state, order.address?.pincode].filter(Boolean).join(", ") || "Address not available"} wide />
      </div>
      {profileError && <p className="form-error customer-email-error">{profileError}</p>}
      <section className="customer-order-items" aria-label="Products in this order">
        <h3>Products in this order</h3>
        {order.items.map((item, index) => <article className="customer-order-item" key={`${item.productId}-${item.option ?? "default"}-${index}`}>
          {item.image ? <img src={item.image} alt={item.name} /> : <span className="customer-order-item-image"><PackageCheck size={19} /></span>}
          <div className="customer-order-item-info">
            <strong>{item.name}</strong>
            <span>{[item.category, item.unit].filter(Boolean).join(" · ") || "Product details"}</span>
            <span>Quantity: {item.quantity}{item.option ? ` · Size / option: ${item.option}` : ""}</span>
            <span>Unit price: {formatPrice(item.price)}</span>
          </div>
          <strong className="customer-order-item-total">{formatPrice(item.price * item.quantity)}</strong>
        </article>)}
      </section>
      <div className="customer-order-summary">
        {typeof order.subtotal === "number" && <div><span>Subtotal</span><strong>{formatPrice(order.subtotal)}</strong></div>}
        {typeof order.discount === "number" && order.discount > 0 && <div><span>Discount</span><strong>−{formatPrice(order.discount)}</strong></div>}
        {typeof order.deliveryFee === "number" && <div><span>Delivery</span><strong>{order.deliveryFee ? formatPrice(order.deliveryFee) : "Free"}</strong></div>}
        <div><span>Order total</span><strong>{formatPrice(order.total)}</strong></div>
        <div><span>Order status</span><strong className={`order-status status-${order.status}`}>{order.status}</strong></div>
        <div><span>Payment</span><strong>{order.payment?.provider === "demo" ? `Demo · ${order.payment.method === "cod" ? "Cash on delivery" : "Not charged"}` : order.payment?.provider === "razorpay" ? "Razorpay · Verified" : order.payment?.provider === "cod" ? "Cash on delivery" : order.payment?.provider || "Not recorded"}</strong></div>
      </div>
      <div className="modal-actions"><button type="button" className="button button-dark" onClick={onClose}>Done</button></div>
    </section>
  </div>;
}

function CustomerDetail({ icon, label, value, wide = false }: { icon: React.ReactNode; label: string; value: string; wide?: boolean }) {
  return <div className={`customer-detail ${wide ? "field-wide" : ""}`}><span>{icon}</span><div><small>{label}</small><strong>{value}</strong></div></div>;
}
