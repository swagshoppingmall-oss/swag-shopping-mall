import Link from "next/link";

type PolicySection = {
  heading: string;
  paragraphs?: string[];
  bullets?: string[];
};

type PolicyPageProps = {
  title: string;
  intro: string;
  sections: PolicySection[];
};

export function PolicyPage({ title, intro, sections }: PolicyPageProps) {
  return (
    <article className="shell page-shell policy-page">
      <header className="policy-heading">
        <span className="eyebrow">SWAG SHOPPING MALL · CUSTOMER INFORMATION</span>
        <h1>{title}</h1>
        <p>{intro}</p>
        <small>Last updated: 30 November 2026</small>
      </header>
      <div className="policy-content">
        {sections.map((section, index) => (
          <section className="policy-section" key={section.heading}>
            <span className="policy-section-number">{String(index + 1).padStart(2, "0")}</span>
            <div>
              <h2>{section.heading}</h2>
              {section.paragraphs?.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
              {section.bullets && <ul>{section.bullets.map((bullet) => <li key={bullet}>{bullet}</li>)}</ul>}
            </div>
          </section>
        ))}
      </div>
      <nav className="policy-related" aria-label="Related policies">
        <span>Related information</span>
        <Link href="/privacy-policy">Privacy policy</Link>
        <Link href="/terms-and-conditions">Terms &amp; conditions</Link>
        <Link href="/orders">Track an order</Link>
      </nav>
    </article>
  );
}
