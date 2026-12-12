import {
  callChatCompletion,
  isProfileReady,
  resolveModelName,
  streamChatCompletion,
} from './llm';
import { extractStreamingQuotes, parseExpandedQueries } from './parser';
import {
  buildGroundedSynthesisMessages,
  buildQueryExpansionMessages,
} from './prompts';
import { hasAnySearchProviderEnabled, runMultiSourceSearch } from './search';
import { addHistoryRecord, getSettings } from './storage';
import type {
  MatchRequest,
  MatchStreamEvent,
  SearchHit,
  VerificationLevel,
} from './types';

export async function executeQuoteMatch(params: {
  request: MatchRequest;
  emit: (event: MatchStreamEvent) => void;
  signal?: AbortSignal;
}): Promise<void> {
  const { request, emit, signal } = params;
  const { requestId, input, category, mode, followUp, excludeTexts } = request;

  const trimmedInput = input.trim();
  if (!trimmedInput) {
    emit({ type: 'error', requestId, error: '请输入一段描述、关键词或随口闲聊。' });
    return;
  }

  const settings = await getSettings();
  const profile =
    settings.profiles.find((p) => p.id === (request.profileId || settings.activeProfileId)) ||
    settings.profiles[0];

  const ready = isProfileReady(profile);
  if (!ready.ok) {
    emit({
      type: 'error',
      requestId,
      error: ready.reason || '请先配置 AI 接口',
      needsConfig: true,
    });
    return;
  }

  const count = request.count || settings.defaultCount || 4;
  const isModelNativeWeb =
    mode === 'search_first' &&
    profile.preset === 'openrouter' &&
    Boolean(profile.useOpenRouterOnline);

  const shouldUseExternalSearch =
    mode === 'search_first' &&
    !isModelNativeWeb &&
    hasAnySearchProviderEnabled(settings.search);

  let queries: string[] = [];
  let searchHits: SearchHit[] = [];

  try {
    if (shouldUseExternalSearch) {
      // Step 1: Query Expansion
      emit({
        type: 'stage',
        requestId,
        stage: 'analyzing',
        message: '正在理解语境并提炼检索关键词…',
      });

      try {
        const expandRaw = await callChatCompletion({
          profile,
          messages: buildQueryExpansionMessages({
            input: trimmedInput,
            category,
            followUp,
          }),
          temperature: 0.4,
          maxTokens: 260,
          enableNativeWeb: false,
          signal,
        });
        queries = parseExpandedQueries(expandRaw, trimmedInput);
      } catch (err) {
        if ((err as Error)?.name === 'AbortError') return;
        // Fallback to direct keyword query if expansion call fails mildly
        queries = parseExpandedQueries('', trimmedInput);
      }

      emit({ type: 'queries', requestId, queries });

      // Step 2: Parallel Multi-Source Web Search
      emit({
        type: 'stage',
        requestId,
        stage: 'searching',
        message: `正在并发联网检索（${queries.length} 组关键词）…`,
      });

      const searchResult = await runMultiSourceSearch({
        queries,
        config: settings.search,
        signal,
      });
      searchHits = searchResult.hits;

      emit({
        type: 'search_done',
        requestId,
        totalHits: searchHits.length,
        providers: searchResult.summaries,
      });

      emit({
        type: 'stage',
        requestId,
        stage: 'synthesizing',
        message:
          searchHits.length > 0
            ? `已抓取 ${searchHits.length} 条真实网页资料，正在精筛金句…`
            : '外部检索未命中直接资料，正切换严格真实性筛选…',
      });
    } else if (isModelNativeWeb) {
      emit({
        type: 'stage',
        requestId,
        stage: 'searching',
        message: '正在通过 OpenRouter :online 原生联网检索并匹配…',
      });
    } else {
      emit({
        type: 'stage',
        requestId,
        stage: 'streaming',
        message: '正在极速匹配贴切金句…',
      });
    }

    const defaultVerified: VerificationLevel = isModelNativeWeb
      ? 'model_web'
      : searchHits.length > 0
        ? 'web'
        : 'unverified';

    const synthesisMessages = buildGroundedSynthesisMessages({
      input: trimmedInput,
      category,
      count,
      searchHits,
      followUp,
      excludeTexts,
      customInstruction: settings.customSystemInstruction,
      isModelNativeWeb,
    });

    let lastEmittedCount = 0;

    const fullText = await streamChatCompletion({
      profile,
      messages: synthesisMessages,
      temperature: profile.temperature ?? 0.7,
      maxTokens: 2400,
      enableNativeWeb: isModelNativeWeb,
      signal,
      onDelta: (_chunk, accumulated) => {
        const partialQuotes = extractStreamingQuotes(accumulated, defaultVerified);
        if (partialQuotes.length > lastEmittedCount) {
          lastEmittedCount = partialQuotes.length;
          emit({
            type: 'partial',
            requestId,
            quotes: partialQuotes,
            rawText: accumulated,
          });
        }
      },
    });

    const finalQuotes = extractStreamingQuotes(fullText, defaultVerified);
    if (finalQuotes.length === 0) {
      emit({
        type: 'error',
        requestId,
        error: '模型返回了非结构化内容，未能解析出金句。你可以点击「重试」或换一个指令遵循更强的模型。',
      });
      return;
    }

    // Persist to local history
    await addHistoryRecord({
      input: trimmedInput,
      category,
      mode,
      followUp,
      quotes: finalQuotes,
    });

    emit({
      type: 'done',
      requestId,
      quotes: finalQuotes,
      usedWebSearch: shouldUseExternalSearch || isModelNativeWeb,
      searchHitsCount: searchHits.length,
      queries,
      profileName: profile.name,
      model: resolveModelName(profile, isModelNativeWeb),
    });
  } catch (err) {
    if ((err as Error)?.name === 'AbortError') return;
    emit({
      type: 'error',
      requestId,
      error: (err as Error)?.message || '匹配过程中发生未知错误',
    });
  }
}
