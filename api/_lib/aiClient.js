import { decryptSecret, encryptSecret, maskSecret } from './crypto.js';
import { parseExtraJson } from './validation.js';

const DEFAULT_TIMEOUT_MS = 25000;

export function getEnvAiConfig() {
  let extraParameters = {};
  try {
    extraParameters = parseExtraJson(process.env.AI_EXTRA_PARAMETERS || '{}');
  } catch {
    extraParameters = {};
  }

  return {
    modelName: process.env.AI_MODEL_NAME || 'Meu modelo IA',
    provider: process.env.AI_PROVIDER || 'Personalizado',
    endpoint: process.env.AI_API_ENDPOINT || '',
    apiKey: process.env.AI_API_KEY || '',
    modelId: process.env.AI_MODEL_ID || '',
    format: process.env.AI_API_FORMAT === 'anthropic' ? 'anthropic' : 'openai',
    extraParameters
  };
}

export async function loadAiConfig(db) {
  const fallback = getEnvAiConfig();
  if (!db) return fallback;

  try {
    const snap = await db.collection('system_settings').doc('ai_config').get();
    if (!snap.exists) return fallback;
    const data = snap.data() || {};
    const decryptedKey = data.encryptedApiKey ? decryptSecret(data.encryptedApiKey) : '';
    return {
      modelName: data.modelName || fallback.modelName,
      provider: data.provider || fallback.provider,
      endpoint: data.endpoint || fallback.endpoint,
      apiKey: decryptedKey || fallback.apiKey,
      modelId: data.modelId || fallback.modelId,
      format: data.format === 'anthropic' ? 'anthropic' : 'openai',
      extraParameters: data.extraParameters && typeof data.extraParameters === 'object'
        ? data.extraParameters
        : fallback.extraParameters,
      updatedAt: data.updatedAt || null
    };
  } catch {
    return fallback;
  }
}

export async function saveAiConfig(db, input) {
  const current = await loadAiConfig(db);
  const nextApiKey = input.apiKey && !input.apiKey.includes('••••')
    ? input.apiKey.trim()
    : current.apiKey;

  const extraParameters = parseExtraJson(input.extraParameters);
  const payload = {
    modelName: String(input.modelName || '').trim(),
    provider: String(input.provider || '').trim(),
    endpoint: String(input.endpoint || '').trim(),
    modelId: String(input.modelId || '').trim(),
    format: input.format === 'anthropic' ? 'anthropic' : 'openai',
    extraParameters,
    encryptedApiKey: nextApiKey ? encryptSecret(nextApiKey) : '',
    updatedAt: new Date().toISOString()
  };

  if (db) {
    await db.collection('system_settings').doc('ai_config').set(payload, { merge: true });
  }

  return sanitizeAiConfigForClient({
    ...payload,
    apiKey: nextApiKey
  });
}

export function sanitizeAiConfigForClient(config) {
  return {
    modelName: config.modelName || '',
    provider: config.provider || '',
    endpoint: config.endpoint || '',
    modelId: config.modelId || '',
    format: config.format === 'anthropic' ? 'anthropic' : 'openai',
    extraParameters: config.extraParameters || {},
    hasApiKey: Boolean(config.apiKey),
    maskedApiKey: config.apiKey ? maskSecret(config.apiKey) : '',
    updatedAt: config.updatedAt || null
  };
}

export function resolveAiEndpoint(endpoint, format) {
  const clean = String(endpoint || '').trim().replace(/\/+$/, '');
  if (!clean) return '';
  if (format === 'anthropic') {
    return clean.endsWith('/messages') ? clean : `${clean}/messages`;
  }
  return clean.endsWith('/chat/completions') ? clean : `${clean}/chat/completions`;
}

export function buildAiRequestPayload(config, messages, systemPrompt) {
  const extra = config.extraParameters && typeof config.extraParameters === 'object'
    ? config.extraParameters
    : {};

  if (config.format === 'anthropic') {
    const normalizedMessages = messages
      .filter((m) => m.role === 'user' || m.role === 'assistant')
      .map((m) => ({ role: m.role, content: String(m.content || '') }));

    return {
      url: resolveAiEndpoint(config.endpoint, 'anthropic'),
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': config.apiKey,
        'anthropic-version': extra.anthropic_version || '2023-06-01',
        ...(extra.headers && typeof extra.headers === 'object' ? extra.headers : {})
      },
      body: {
        model: config.modelId,
        max_tokens: Number(extra.max_tokens) || 1024,
        ...(systemPrompt ? { system: systemPrompt } : {}),
        ...omitReservedExtra(extra, ['headers', 'anthropic_version', 'model', 'messages', 'system']),
        messages: normalizedMessages
      }
    };
  }

  const openAiMessages = [];
  if (systemPrompt) {
    openAiMessages.push({ role: 'system', content: systemPrompt });
  }
  for (const m of messages) {
    if (m.role === 'user' || m.role === 'assistant') {
      openAiMessages.push({ role: m.role, content: String(m.content || '') });
    }
  }

  return {
    url: resolveAiEndpoint(config.endpoint, 'openai'),
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${config.apiKey}`,
      ...(extra.headers && typeof extra.headers === 'object' ? extra.headers : {})
    },
    body: {
      model: config.modelId,
      ...omitReservedExtra(extra, ['headers', 'model', 'messages']),
      messages: openAiMessages
    }
  };
}

function omitReservedExtra(extra, keys) {
  const clone = { ...extra };
  for (const k of keys) {
    delete clone[k];
  }
  return clone;
}

export function extractAiTextResponse(data, format) {
  if (!data || typeof data !== 'object') return '';
  if (format === 'anthropic') {
    if (Array.isArray(data.content)) {
      return data.content
        .filter((part) => part && part.type === 'text')
        .map((part) => part.text)
        .join('\n')
        .trim();
    }
    return '';
  }
  const choice = Array.isArray(data.choices) ? data.choices[0] : null;
  if (choice?.message?.content) {
    return String(choice.message.content).trim();
  }
  if (typeof choice?.text === 'string') {
    return choice.text.trim();
  }
  return '';
}

export async function callConfiguredAi(config, messages, systemPrompt, timeoutMs = DEFAULT_TIMEOUT_MS) {
  if (!config.endpoint || !config.apiKey || !config.modelId) {
    const err = new Error('DS AI não está configurada. Acesse Administração > Configurações de IA.');
    err.statusCode = 503;
    throw err;
  }

  const { url, headers, body } = buildAiRequestPayload(config, messages, systemPrompt);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      signal: controller.signal
    });

    const text = await response.text();
    let parsed = null;
    try {
      parsed = text ? JSON.parse(text) : null;
    } catch {
      parsed = null;
    }

    if (!response.ok) {
      const apiMsg = parsed?.error?.message || parsed?.message || `HTTP ${response.status}`;
      const err = new Error(`Falha no provedor de IA (${response.status}): ${apiMsg}`);
      err.statusCode = 502;
      throw err;
    }

    const content = extractAiTextResponse(parsed, config.format);
    if (!content) {
      const err = new Error('O provedor de IA retornou uma resposta vazia ou em formato inesperado.');
      err.statusCode = 502;
      throw err;
    }

    return {
      content,
      modelName: config.modelName,
      modelId: config.modelId,
      format: config.format
    };
  } catch (err) {
    if (err.name === 'AbortError') {
      const timeoutErr = new Error('Tempo limite excedido ao conectar com a API de IA.');
      timeoutErr.statusCode = 504;
      throw timeoutErr;
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}
