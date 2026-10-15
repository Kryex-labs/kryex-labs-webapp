/* Renders one schema.org JSON-LD block. Server component — the data is
   serialized into the HTML so crawlers read it without running JS. */
export default function JsonLd({ data }: { data: object }) {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }}
    />
  );
}
