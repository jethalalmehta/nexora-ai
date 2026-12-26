import { LocalAiStatus } from '../types';

export const LOCAL_AI_MODELS = [
  {
    id: 'onnx-community/Qwen2.5-0.5B-Instruct',
    label: 'Qwen2.5 0.5B Instruct (Recommended)',
    sizeNote: '~350 MB quantized, cached locally',
  },
  {
    id: 'HuggingFaceTB/SmolLM2-135M-Instruct',
    label: 'SmolLM2 135M Instruct (Ultra-Light / Mobile)',
    sizeNote: '~100 MB quantized, cached locally',
  },
] as const;

type Listener = (status: LocalAiStatus) => void;

function detectIsMobile(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
}

function detectWebGpuAvailable(): boolean {
  if (typeof navigator === 'undefined') return false;
  return 'gpu' in navigator;
}

class LocalAiService {
  private worker: Worker | null = null;
  private listeners = new Set<Listener>();
  private pending = new Map<string, { resolve: (v: string) => void; reject: (e: Error) => void }>();
  private loadPromise: Promise<boolean> | null = null;

  private status: LocalAiStatus = {
    mode: typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'rule_based',
    modelId: detectIsMobile() ? LOCAL_AI_MODELS[1].id : LOCAL_AI_MODELS[0].id,
    device: 'none',
    progress: 0,
    statusText: 'Running fast deterministic Rule-Based Mode. Load Local AI anytime for on-device LLM reasoning.',
    isLoaded: false,
    isBusy: false,
    webGpuSupported: detectWebGpuAvailable(),
    isMobileDevice: detectIsMobile(),
  };

  constructor() {
    if (typeof window !== 'undefined') {
      window.addEventListener('online', () => {
        if (!this.status.isLoaded) {
          this.updateStatus({ mode: 'rule_based', error: undefined });
        }
      });
      window.addEventListener('offline', () => {
        if (!this.status.isLoaded) {
          this.updateStatus({
            mode: 'offline',
            statusText: 'Offline Mode — all deterministic tools, IndexedDB, PDF extraction & calendar continue working locally.',
          });
        }
      });
    }
  }

  getStatus(): LocalAiStatus {
    return { ...this.status };
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    listener(this.getStatus());
    return () => this.listeners.delete(listener);
  }

  private updateStatus(partial: Partial<LocalAiStatus>) {
    this.status = { ...this.status, ...partial };
    const snap = this.getStatus();
    this.listeners.forEach((fn) => fn(snap));
  }

  private ensureWorker(): Worker {
    if (this.worker) return this.worker;
    this.worker = new Worker(new URL('../workers/localAi.worker.ts', import.meta.url), {
      type: 'module',
    });

    this.worker.onmessage = (event: MessageEvent) => {
      const msg = event.data;
      if (msg.type === 'progress') {
        this.updateStatus({
          mode: 'downloading_model',
          progress: msg.progress || 0,
          statusText: msg.statusText || 'Downloading model weights...',
          device: msg.device || this.status.device,
          isBusy: true,
          error: undefined,
        });
      } else if (msg.type === 'loaded') {
        this.updateStatus({
          mode: 'local_ai_ready',
          modelId: msg.modelId || this.status.modelId,
          device: msg.device || 'wasm',
          progress: 100,
          statusText: `Local AI Ready (${(msg.device || 'wasm').toUpperCase()}) · cached in browser`,
          isLoaded: true,
          isBusy: false,
          error: undefined,
        });
        const p = this.pending.get(msg.id);
        if (p) {
          this.pending.delete(msg.id);
          p.resolve('loaded');
        }
      } else if (msg.type === 'generated') {
        this.updateStatus({
          mode: 'local_ai_ready',
          isBusy: false,
          statusText: `Local AI Ready (${(msg.device || this.status.device).toUpperCase()})`,
        });
        const p = this.pending.get(msg.id);
        if (p) {
          this.pending.delete(msg.id);
          p.resolve(msg.text || '');
        }
      } else if (msg.type === 'unloaded') {
        this.updateStatus({
          mode: typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'rule_based',
          isLoaded: false,
          isBusy: false,
          progress: 0,
          device: 'none',
          statusText: 'Local AI unloaded. Running Rule-Based Mode.',
        });
      } else if (msg.type === 'error') {
        const errText = msg.error || 'Local AI error — switched safely to Rule-Based Mode.';
        this.updateStatus({
          mode: this.status.isLoaded ? 'local_ai_ready' : typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'rule_based',
          isBusy: false,
          error: errText,
          statusText: this.status.isLoaded
            ? 'Local AI Ready (last inference failed)'
            : 'Rule-Based Mode active (Local AI download unavailable — app remains fully usable).',
        });
        const p = this.pending.get(msg.id);
        if (p) {
          this.pending.delete(msg.id);
          p.reject(new Error(errText));
        }
      }
    };

    this.worker.onerror = (err) => {
      this.updateStatus({
        mode: 'rule_based',
        isLoaded: false,
        isBusy: false,
        error: err.message || 'Web Worker unavailable — continuing in Rule-Based Mode.',
        statusText: 'Rule-Based Mode active (Web Worker unavailable on this device).',
      });
    };

    return this.worker;
  }

  async loadModel(modelId?: string): Promise<boolean> {
    if (typeof window === 'undefined' || typeof Worker === 'undefined') {
      this.updateStatus({
        mode: 'rule_based',
        error: 'Web Workers are unavailable in this browser.',
      });
      return false;
    }

    const target = modelId || this.status.modelId;
    if (this.status.isLoaded && this.status.modelId === target) return true;
    if (this.loadPromise) return this.loadPromise;

    this.updateStatus({
      mode: 'downloading_model',
      modelId: target,
      progress: 1,
      statusText: `Preparing ${target}...`,
      isBusy: true,
      error: undefined,
    });

    this.loadPromise = new Promise<boolean>((resolve) => {
      const id = `load-${Date.now()}`;
      this.pending.set(id, {
        resolve: () => {
          this.loadPromise = null;
          resolve(true);
        },
        reject: () => {
          this.loadPromise = null;
          resolve(false);
        },
      });
      try {
        const w = this.ensureWorker();
        w.postMessage({ id, type: 'load', modelId: target });
      } catch (e) {
        this.pending.delete(id);
        this.loadPromise = null;
        this.updateStatus({
          mode: 'rule_based',
          isBusy: false,
          error: e instanceof Error ? e.message : 'Unable to start Local AI worker.',
        });
        resolve(false);
      }
    });

    return this.loadPromise;
  }

  unloadModel(): void {
    if (this.worker) {
      this.worker.postMessage({ id: `unload-${Date.now()}`, type: 'unload' });
    }
  }

  async generate(
    messages: { role: 'system' | 'user' | 'assistant'; content: string }[],
    maxNewTokens = 220
  ): Promise<{ ok: boolean; text?: string; error?: string }> {
    if (!this.status.isLoaded || !this.worker) {
      return { ok: false, error: 'Local AI model is not loaded.' };
    }
    this.updateStatus({
      mode: 'local_ai_processing',
      isBusy: true,
      statusText: `Generating response locally (${this.status.device.toUpperCase()})...`,
    });
    const id = `gen-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    return new Promise((resolve) => {
      this.pending.set(id, {
        resolve: (text) => resolve({ ok: true, text }),
        reject: (err) => resolve({ ok: false, error: err.message }),
      });
      this.worker!.postMessage({ id, type: 'generate', messages, maxNewTokens });
    });
  }
}

export const localAiService = new LocalAiService();
