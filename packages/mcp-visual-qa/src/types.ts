// Shared contracts for the Connect Your Dots Visual QA MCP server.
// These types are self-contained; no external dependencies are imported yet.

export type LocalHost = 'localhost' | '127.0.0.1' | '::1';

export interface AppStatus {
  ok: boolean;
  status: number | null;
  url: string;
  latencyMs: number | null;
  error?: string;
}

export interface PageHeading {
  tag: string;
  text: string;
}

export interface InteractiveElement {
  role: string | null;
  name: string | null;
  tag: string;
  selector: string;
  disabled: boolean;
  visible: boolean;
}

export interface PageImage {
  src: string | null;
  alt: string | null;
}

export interface PageSnapshot {
  url: string;
  title: string;
  viewport: { width: number; height: number };
  headings: PageHeading[];
  visibleText: string;
  interactive: InteractiveElement[];
  images: PageImage[];
}

export interface ScreenshotSummary {
  url: string;
  viewport: { width: number; height: number } | null;
  bytes: number;
  mimeType: 'image/png';
}

export type McpTextContent = { type: 'text'; text: string };
export type McpImageContent = { type: 'image'; data: string; mimeType: string };
export type McpContent = McpTextContent | McpImageContent;

export interface ToolCallResult {
  content: McpContent[];
  isError?: boolean;
}
