/* ==========================================================================
   Nocturna Libri - Fingerprint SHA-256 do documento (estável entre colegas)
   ========================================================================== */
(function () {
  'use strict';

  const FULL_HASH_LIMIT = 20 * 1024 * 1024; // 20 MB
  const SAMPLE_BYTES = 1024 * 1024;         // 1 MB por janela

  function bufToHex(buffer) {
    const bytes = new Uint8Array(buffer);
    let hex = '';
    for (let i = 0; i < bytes.length; i++) {
      hex += bytes[i].toString(16).padStart(2, '0');
    }
    return hex;
  }

  /**
   * Fallback determinístico FNV-1a estendido (caso crypto.subtle não exista,
   * ex.: contextos HTTP não-localhost antigos).
   */
  function fallbackHash(bytes, totalSize) {
    let h1 = 0x811c9dc5;
    let h2 = 0x1000193;
    const step = Math.max(1, Math.floor(bytes.length / 65536));
    for (let i = 0; i < bytes.length; i += step) {
      h1 ^= bytes[i];
      h1 = Math.imul(h1, 0x01000193);
      h2 ^= bytes[bytes.length - 1 - i];
      h2 = Math.imul(h2, 0x85ebca6b);
    }
    return 'f_' + totalSize.toString(16) + '_' + (h1 >>> 0).toString(16).padStart(8, '0') + (h2 >>> 0).toString(16).padStart(8, '0');
  }

  async function computePdfFingerprint(arrayBuffer) {
    const bytes = arrayBuffer instanceof Uint8Array ? arrayBuffer : new Uint8Array(arrayBuffer);
    const totalSize = bytes.byteLength;
    let payload = bytes;

    if (totalSize > FULL_HASH_LIMIT) {
      // Para arquivos gigantes, combina início + meio + fim + tamanho total
      const midStart = Math.max(0, Math.floor((totalSize - SAMPLE_BYTES) / 2));
      const endStart = Math.max(0, totalSize - SAMPLE_BYTES);
      const sizeBytes = new TextEncoder().encode('NL:' + totalSize + ':');
      const combined = new Uint8Array(sizeBytes.length + SAMPLE_BYTES * 3);
      combined.set(sizeBytes, 0);
      combined.set(bytes.subarray(0, SAMPLE_BYTES), sizeBytes.length);
      combined.set(bytes.subarray(midStart, midStart + SAMPLE_BYTES), sizeBytes.length + SAMPLE_BYTES);
      combined.set(bytes.subarray(endStart, totalSize), sizeBytes.length + SAMPLE_BYTES * 2);
      payload = combined;
    }

    if (typeof crypto !== 'undefined' && crypto.subtle && typeof crypto.subtle.digest === 'function') {
      try {
        const digest = await crypto.subtle.digest('SHA-256', payload);
        return (totalSize > FULL_HASH_LIMIT ? 's256_' : 'sha256_') + bufToHex(digest);
      } catch (e) {
        return fallbackHash(payload, totalSize);
      }
    }

    return fallbackHash(payload, totalSize);
  }

  window.NL = window.NL || {};
  window.NL.computePdfFingerprint = computePdfFingerprint;
})();
