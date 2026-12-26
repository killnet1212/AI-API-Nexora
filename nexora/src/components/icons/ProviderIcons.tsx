import type { CSSProperties } from 'react';

/* Real brand SVGs from @lobehub/icons-static-svg (MIT).
   They are bundled locally, so the app does not depend on a CDN. */
import openai from '../../assets/providers/openai.svg?raw';
import anthropic from '../../assets/providers/anthropic.svg?raw';
import gemini from '../../assets/providers/gemini.svg?raw';
import deepseek from '../../assets/providers/deepseek.svg?raw';
import xai from '../../assets/providers/xai.svg?raw';
import mistral from '../../assets/providers/mistral.svg?raw';
import qwen from '../../assets/providers/qwen.svg?raw';
import cohere from '../../assets/providers/cohere.svg?raw';
import perplexity from '../../assets/providers/perplexity.svg?raw';
import groq from '../../assets/providers/groq.svg?raw';
import together from '../../assets/providers/together.svg?raw';
import fireworks from '../../assets/providers/fireworks.svg?raw';
import cerebras from '../../assets/providers/cerebras.svg?raw';
import huggingface from '../../assets/providers/huggingface.svg?raw';
import openrouter from '../../assets/providers/openrouter.svg?raw';
import nvidia from '../../assets/providers/nvidia.svg?raw';
import azure from '../../assets/providers/azure.svg?raw';
import bedrock from '../../assets/providers/bedrock.svg?raw';
import moonshot from '../../assets/providers/moonshot.svg?raw';
import zhipu from '../../assets/providers/zhipu.svg?raw';
import yandex from '../../assets/providers/yandex.svg?raw';
import pollinations from '../../assets/providers/pollinations.svg?raw';

type P = { size?: number; style?: CSSProperties; className?: string };
const SOURCES: Record<string, { svg: string; color?: string }> = {
  openai: { svg: openai, color: '#ffffff' },
  anthropic: { svg: anthropic },
  gemini: { svg: gemini },
  deepseek: { svg: deepseek },
  xai: { svg: xai, color: '#ffffff' },
  mistral: { svg: mistral },
  'mistral-hosted': { svg: mistral },
  qwen: { svg: qwen },
  cohere: { svg: cohere },
  perplexity: { svg: perplexity },
  groq: { svg: groq, color: '#f55036' },
  together: { svg: together },
  fireworks: { svg: fireworks },
  cerebras: { svg: cerebras },
  huggingface: { svg: huggingface },
  openrouter: { svg: openrouter },
  nvidia: { svg: nvidia },
  azure: { svg: azure },
  bedrock: { svg: bedrock },
  moonshot: { svg: moonshot, color: '#ffffff' },
  zhipu: { svg: zhipu },
  yandex: { svg: yandex, color: '#fc3f1d' },
  pollinations: { svg: pollinations, color: '#ffffff' },
};

function LocalIcon({ size = 24, style, className }: P) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" style={style} className={className} aria-hidden="true">
      <rect x="2.5" y="4" width="19" height="16" rx="3" fill="#27272a" stroke="#52525b" />
      <path d="m7 9.5 3 2.5-3 2.5M12.5 15h4.5" fill="none" stroke="#a1a1aa" strokeWidth="1.7" strokeLinecap="round" />
    </svg>
  );
}

export function ProviderIcon({ id, size = 24, style, className }: P & { id: string }) {
  const source = SOURCES[id];
  if (!source) return <LocalIcon size={size} style={style} className={className} />;
  return (
    <span
      className={className}
      aria-hidden="true"
      style={{
        ...style,
        display: 'inline-flex',
        width: size,
        height: size,
        flex: 'none',
        fontSize: size,
        lineHeight: 1,
        color: style?.color || source.color || '#ffffff',
      }}
      dangerouslySetInnerHTML={{ __html: source.svg }}
    />
  );
}
