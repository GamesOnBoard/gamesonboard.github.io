/**
 * The model behind live commentary. Qwen3 1.7B is Apache-2.0 (fine for a site
 * that may be sold), small enough for a recent laptop, and follows short
 * instructions well with its thinking mode turned off.
 */
export const AI_MODEL = {
  name: "Qwen3 1.7B",
  license: "Apache-2.0",
  /** WebLLM build with 16-bit shaders: needs the GPU feature shader-f16. */
  f16: "Qwen3-1.7B-q4f16_1-MLC",
  /** Fallback build for GPUs without shader-f16. */
  f32: "Qwen3-1.7B-q4f32_1-MLC",
  /** One-time download shown to the visitor (Hugging Face page: 984 MB). */
  downloadLabel: "about 1 GB",
};
