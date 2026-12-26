/// <reference lib="webworker" />
import { pipeline, env } from '@huggingface/transformers';

// Configure local browser Cache API caching — never loads from local disk paths
env.allowLocalModels = false;
env.useBrowserCache = true;

type TextGenPipeline = any;

let generator: TextGenPipeline | null = null;
let loadedModelId = '';
let activeDevice: 'webgpu' | 'wasm' = 'wasm';

interface WorkerRequest {
  id: string;
  type: 'load' | 'generate' | 'unload';
  modelId?: string;
  messages?: { role: 'system' | 'user' | 'assistant'; content: string }[];
  maxNewTokens?: number;
}

async function detectDevice(): Promise<'webgpu' | 'wasm'> {
  try {
    const nav = self.navigator as Navigator & { gpu?: { requestAdapter: () => Promise<unknown | null> } };
    if (nav?.gpu) {
      const adapter = await nav.gpu.requestAdapter();
      if (adapter) return 'webgpu';
    }
  } catch {
    // WebGPU unavailable — fall back to WASM CPU
  }
  return 'wasm';
}

self.onmessage = async (event: MessageEvent<WorkerRequest>) => {
  const { id, type, modelId, messages, maxNewTokens } = event.data;

  if (type === 'unload') {
    generator = null;
    loadedModelId = '';
    self.postMessage({ id, type: 'unloaded' });
    return;
  }

  if (type === 'load') {
    const targetModel = modelId || 'onnx-community/Qwen2.5-0.5B-Instruct';
    try {
      const device = await detectDevice();
      activeDevice = device;

      self.postMessage({
        id,
        type: 'progress',
        progress: 5,
        statusText: `Initializing ${targetModel} (${device.toUpperCase()})...`,
        device,
      });

      const loadWithDevice = async (dev: 'webgpu' | 'wasm') => {
        activeDevice = dev;
        const dtype = dev === 'webgpu' ? 'q4f16' : 'q4';
        return pipeline('text-generation', targetModel, {
          device: dev,
          dtype,
          progress_callback: (info: { status?: string; progress?: number; file?: string }) => {
            const pct = typeof info.progress === 'number' ? Math.round(info.progress) : 0;
            const fileLabel = info.file ? ` (${info.file.split('/').pop()})` : '';
            self.postMessage({
              id,
              type: 'progress',
              progress: Math.max(5, Math.min(99, pct)),
              statusText: `${info.status || 'Downloading'}${fileLabel} — ${pct}%`,
              device: dev,
            });
          },
        });
      };

      try {
        generator = await loadWithDevice(device);
      } catch (primaryErr) {
        if (device === 'webgpu') {
          // Graceful CPU WASM fallback if WebGPU shader/adapter fails
          self.postMessage({
            id,
            type: 'progress',
            progress: 10,
            statusText: 'WebGPU unavailable — falling back to CPU (WASM)...',
            device: 'wasm',
          });
          generator = await loadWithDevice('wasm');
        } else {
          throw primaryErr;
        }
      }

      loadedModelId = targetModel;
      self.postMessage({
        id,
        type: 'loaded',
        modelId: loadedModelId,
        device: activeDevice,
      });
    } catch (err) {
      self.postMessage({
        id,
        type: 'error',
        error: err instanceof Error ? err.message : 'Failed to load local AI model.',
      });
    }
    return;
  }

  if (type === 'generate') {
    if (!generator) {
      self.postMessage({
        id,
        type: 'error',
        error: 'Local AI model is not loaded yet.',
      });
      return;
    }

    try {
      const output = await generator(messages || [], {
        max_new_tokens: maxNewTokens || 220,
        do_sample: false,
        temperature: 0.2,
      });
      const generated = output?.[0]?.generated_text;
      let text = '';
      if (Array.isArray(generated)) {
        const last = generated[generated.length - 1];
        text = typeof last === 'string' ? last : last?.content || '';
      } else if (typeof generated === 'string') {
        text = generated;
      }
      self.postMessage({
        id,
        type: 'generated',
        text: text.trim(),
        modelId: loadedModelId,
        device: activeDevice,
      });
    } catch (err) {
      self.postMessage({
        id,
        type: 'error',
        error: err instanceof Error ? err.message : 'Local inference failed.',
      });
    }
  }
};
