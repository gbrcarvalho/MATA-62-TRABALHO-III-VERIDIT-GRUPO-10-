export type SessionArtifact = {
  mimeType: string;
  bytes: Buffer;
};

export type SessionFrame = {
  mimeType: 'image/jpeg';
  data: Buffer;
  width: number;
  height: number;
};

export type MouseInput = {
  type: 'mouse';
  action: 'move' | 'down' | 'up' | 'click' | 'wheel';
  x: number;
  y: number;
  button?: 'left' | 'right' | 'middle';
  deltaX?: number;
  deltaY?: number;
  clickCount?: number;
};

export type KeyInput = {
  type: 'key';
  action: 'down' | 'up' | 'press';
  key: string;
};

export type TextInput = {
  type: 'text';
  text: string;
};

export type SessionInput = MouseInput | KeyInput | TextInput;

export abstract class RemoteBrowserSession {
  abstract readonly captureId: string;
  abstract readonly startedAt: Date;
  abstract readonly viewport: { width: number; height: number };
  abstract screenshot(): Promise<SessionArtifact>;
  abstract elapsedMs(): number;
  abstract applyInput(input: SessionInput): Promise<void>;
  abstract onFrame(listener: (frame: SessionFrame) => void): () => void;
  abstract close(): Promise<SessionArtifact | null>;
  abstract abort(): Promise<void>;
}
