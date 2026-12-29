/**
 * GBS Hospital Management System — Whole-System Lossless Translation Engine
 * Ensures switching language translates the ENTIRE visible application (headers, tabs,
 * buttons, table columns, form labels, placeholders, empty states, modals & module views)
 * while strictly preserving patient names, IDs, MRNs, emails, codes, input values, and
 * lossless round-trip restoration back to English.
 */

import { PHRASE_LOOKUP } from './phraseCatalog.js';

const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'CODE', 'PRE', 'TEXTAREA', 'NOSCRIPT', 'SVG']);
const SKIP_PATTERN = /^(?:https?:\/\/|mailto:|[\w.+-]+@[\w.-]+\.[a-z]{2,}|(?:MRN|TEN|INS|SUB|GBS|INV|PAT|RX|LAB|RAD|CLM|OT|EMG|BLD|MRT|HR|DOC|VRF)-[\w-]+|[0-9\s.,:%$€£₵+\-/()]+|(?:A|B|AB|O)[+-])$/i;

const textNodeOriginals = new WeakMap();
const attrOriginals = new WeakMap();

/**
 * Pure translation helper for any UI text string.
 * Preserves leading/trailing whitespace and punctuation markers (*, :, ->, →, ..., •).
 */
export function translateTextValue(rawText, languageCode) {
  if (typeof rawText !== 'string' || !rawText.trim()) return rawText;
  const lang = String(languageCode || 'en').toLowerCase();
  if (lang === 'en') return rawText;

  const dict = PHRASE_LOOKUP[lang];
  if (!dict) return rawText;

  const leadMatch = rawText.match(/^(\s*)/);
  const trailMatch = rawText.match(/(\s*)$/);
  const leading = leadMatch ? leadMatch[1] : '';
  const trailing = trailMatch ? trailMatch[1] : '';
  const core = rawText.trim();

  if (core.length < 2 || SKIP_PATTERN.test(core)) {
    return rawText;
  }

  // 1. Direct exact lookup (case-insensitive)
  const exact = dict.get(core.toLowerCase());
  if (exact) {
    return `${leading}${exact}${trailing}`;
  }

  // 2. Strip trailing UI punctuation (*, :, →, ->, ..., !) and re-attach after translation
  const suffixMatch = core.match(/^(.+?)(\s*(?:\*|:|→|->|\.\.\.|!|\?))$/);
  if (suffixMatch) {
    const base = suffixMatch[1].trim();
    const suffix = suffixMatch[2];
    const baseTranslated = dict.get(base.toLowerCase());
    if (baseTranslated) {
      return `${leading}${baseTranslated}${suffix}${trailing}`;
    }
  }

  // 3. Compound UI labels joined by " • ", " | ", " — ", or " / "
  for (const sep of [' • ', ' | ', ' — ', ' / ']) {
    if (core.includes(sep)) {
      const parts = core.split(sep);
      let changed = false;
      const mapped = parts.map((part) => {
        const sub = translateTextValue(part, lang);
        if (sub !== part) changed = true;
        return sub;
      });
      if (changed) {
        return `${leading}${mapped.join(sep)}${trailing}`;
      }
    }
  }

  return rawText;
}

function isInsideSkippedElement(node) {
  let el = node?.nodeType === 1 ? node : node?.parentElement;
  while (el) {
    if (SKIP_TAGS.has(el.tagName)) return true;
    if (el.getAttribute && el.getAttribute('data-no-translate') === 'true') return true;
    el = el.parentElement;
  }
  return false;
}

function translateSingleTextNode(node, languageCode) {
  if (!node || node.nodeType !== 3 || isInsideSkippedElement(node)) return;

  const currentVal = node.nodeValue || '';
  if (!currentVal.trim()) return;

  // Track original English text losslessly. If React updated text to a new English string, refresh baseline.
  let original = textNodeOriginals.get(node);
  if (original === undefined) {
    original = currentVal;
    textNodeOriginals.set(node, original);
  } else if (languageCode === 'en') {
    if (currentVal !== original) {
      node.nodeValue = original;
    }
    return;
  } else {
    // Check if React replaced the text with a brand-new string different from our previous translation
    const expectedPrev = translateTextValue(original, languageCode);
    if (currentVal !== original && currentVal !== expectedPrev) {
      original = currentVal;
      textNodeOriginals.set(node, original);
    }
  }

  const nextVal = translateTextValue(original, languageCode);
  if (nextVal !== currentVal) {
    node.nodeValue = nextVal;
  }
}

function translateElementAttributes(el, languageCode) {
  if (!el || el.nodeType !== 1 || isInsideSkippedElement(el)) return;
  let stored = attrOriginals.get(el);

  for (const attr of ['placeholder', 'aria-label']) {
    if (!el.hasAttribute || !el.hasAttribute(attr)) continue;
    const current = el.getAttribute(attr) || '';
    if (!current.trim()) continue;

    if (!stored) {
      stored = {};
      attrOriginals.set(el, stored);
    }
    if (stored[attr] === undefined) {
      stored[attr] = current;
    } else if (languageCode === 'en') {
      if (current !== stored[attr]) {
        el.setAttribute(attr, stored[attr]);
      }
      continue;
    } else {
      const expectedPrev = translateTextValue(stored[attr], languageCode);
      if (current !== stored[attr] && current !== expectedPrev) {
        stored[attr] = current;
      }
    }

    const nextVal = translateTextValue(stored[attr], languageCode);
    if (nextVal !== current) {
      el.setAttribute(attr, nextVal);
    }
  }
}

/**
 * Walks a DOM subtree and applies lossless translation (or exact English restore).
 */
export function applyDomTranslation(rootEl, languageCode) {
  if (!rootEl || typeof document === 'undefined') return;
  const lang = String(languageCode || 'en').toLowerCase();

  // Translate element attributes
  if (rootEl.nodeType === 1) {
    translateElementAttributes(rootEl, lang);
    const elements = rootEl.querySelectorAll('[placeholder], [aria-label]');
    for (let i = 0; i < elements.length; i++) {
      translateElementAttributes(elements[i], lang);
    }
  }

  // Translate text nodes via TreeWalker
  const walker = document.createTreeWalker(rootEl, NodeFilter.SHOW_TEXT);
  let node = walker.nextNode();
  while (node) {
    translateSingleTextNode(node, lang);
    node = walker.nextNode();
  }
}

/**
 * Starts a MutationObserver on rootEl so dynamically mounted modals, tables,
 * and sub-tabs automatically translate whenever languageCode !== 'en'.
 */
export function startDomTranslationObserver(rootEl, getLanguageCode) {
  if (!rootEl || typeof MutationObserver === 'undefined') {
    return () => {};
  }

  let isApplying = false;
  let scheduled = false;

  const runPass = () => {
    scheduled = false;
    if (isApplying) return;
    isApplying = true;
    try {
      applyDomTranslation(rootEl, getLanguageCode());
    } finally {
      isApplying = false;
    }
  };

  const observer = new MutationObserver(() => {
    if (isApplying || scheduled) return;
    if (getLanguageCode() === 'en') return;
    scheduled = true;
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(runPass);
    } else {
      setTimeout(runPass, 16);
    }
  });

  observer.observe(rootEl, {
    childList: true,
    subtree: true,
    characterData: true,
  });

  return () => observer.disconnect();
}
