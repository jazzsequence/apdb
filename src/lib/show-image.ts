import { parseDocument } from 'yaml';

/**
 * A record's YAML with an image added. Edits the document rather than writing it
 * out afresh, which would drop its comments.
 */
export function withImage(source: string, image: unknown): string {
  const doc = parseDocument(source);
  doc.set('image', doc.createNode(image));
  return doc.toString();
}
