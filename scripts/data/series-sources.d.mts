export function parseNsidcMonthly(text: string): { year: number; value: number }[];
export function pickNsidcFile(html: string, month?: string): string | null;
export function parseHadsst(text: string, o?: { before?: number }): { year: number; value: number }[];
export function pickHadsstLink(html: string, pageUrl: string): string | null;
export function parseWorldBank(json: unknown): { year: number; value: number }[];
export const SOURCES: { id: string; title: string; label: string; unit: string; decimals: number; extreme: 'min' | 'max' | null; signed?: boolean; baseline?: string; note: string; source: { name: string; url: string; citation: string; license: string }; load(env: Record<string, string | undefined>): Promise<{ rows: { year: number; value: number }[]; file: string }> }[];
