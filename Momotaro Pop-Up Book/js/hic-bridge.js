import * as THREE from '../vendor/three.module.min.js';

/**
 * HTML-in-Canvas bridge for WebGL2 / Three.js r170.
 * Handles:
 *  - Feature detection (Chrome 157+ `content="drawable"` + `updateElementGeometry`,
 *    legacy Chrome 155 `layoutSubtree`, and crisp DOM fallback mode)
 *  - Pre-allocated RGBA8 WebGL2 texture upload via `gl.texElementSubImage2D`
 *  - Exact 4-corner planar homography `DOMMatrix` (with graceful 2D affine fallback)
 *  - Accessible form validation synced with `:user-invalid` and a polite live region
 */

export function detectHICCapabilities(canvas, gl) {
  const hasNativeTextureUpload =
    Boolean(gl) && typeof gl.texElementSubImage2D === 'function';
  const hasSizeOrCapture =
    typeof canvas.getElementImageDefaultSize === 'function' ||
    typeof canvas.captureElementImage === 'function';
  const hasCanvasElementFeature =
    'content' in HTMLCanvasElement.prototype ||
    'layoutSubtree' in HTMLCanvasElement.prototype ||
    typeof canvas.updateElementGeometry === 'function';

  const supportsNativeHIC =
    hasNativeTextureUpload && hasSizeOrCapture && hasCanvasElementFeature;

  // Shipped Chrome 157+ (`content="drawable"`) applies hit-testing directly through
  // `canvas.updateElementGeometry(el, { canvasTransform })`. Setting `el.style.transform`
  // simultaneously would both double-offset `getBoundingClientRect()` and clip pixels out
  // of `texElementSubImage2D()`.
  const usesSpecUpdateGeometry =
    supportsNativeHIC &&
    'content' in HTMLCanvasElement.prototype &&
    typeof canvas.updateElementGeometry === 'function';

  return {
    supportsNativeHIC,
    usesSpecUpdateGeometry
  };
}

export function getElementImageSize(canvas, element) {
  if (typeof canvas.getElementImageDefaultSize === 'function') {
    try {
      const size = canvas.getElementImageDefaultSize(element);
      if (size && size.width > 0 && size.height > 0) {
        return {
          width: Math.ceil(size.width),
          height: Math.ceil(size.height)
        };
      }
    } catch (_err) {
      // Fall through to captureElementImage
    }
  }

  if (typeof canvas.captureElementImage === 'function') {
    let img = null;
    try {
      img = canvas.captureElementImage(element);
      const w = Math.ceil(img.width);
      const h = Math.ceil(img.height);
      return w > 0 && h > 0 ? { width: w, height: h } : null;
    } catch (_err) {
      if (typeof canvas.requestPaint === 'function') {
        canvas.requestPaint();
      }
      return null;
    } finally {
      if (img && typeof img.close === 'function') {
        img.close();
      }
    }
  }

  return null;
}

export function createNativeTextureHandle(renderer, gl) {
  const nativeGLTexture = gl.createTexture();
  const threeTexture = new THREE.Texture();
  threeTexture.flipY = false;
  threeTexture.generateMipmaps = false;
  threeTexture.minFilter = THREE.LinearFilter;
  threeTexture.magFilter = THREE.LinearFilter;
  threeTexture.wrapS = THREE.ClampToEdgeWrapping;
  threeTexture.wrapT = THREE.ClampToEdgeWrapping;
  threeTexture.colorSpace = THREE.SRGBColorSpace;
  threeTexture.premultiplyAlpha = true;

  const props = renderer.properties.get(threeTexture);
  props.__webglTexture = nativeGLTexture;
  props.__webglInit = true;

  return {
    nativeGLTexture,
    threeTexture,
    width: 0,
    height: 0,
    uploaded: false
  };
}

function getAnisotropyExt(gl) {
  return (
    gl.getExtension('EXT_texture_filter_anisotropic') ||
    gl.getExtension('WEBKIT_EXT_texture_filter_anisotropic') ||
    null
  );
}

export function uploadElementTexture(renderer, gl, canvas, element, handle, anisoExt = null) {
  const size = getElementImageSize(canvas, element);
  if (!size) return false;

  const { width, height } = size;
  gl.bindTexture(gl.TEXTURE_2D, handle.nativeGLTexture);

  if (handle.width !== width || handle.height !== height) {
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA8,
      width,
      height,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      null
    );
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    const ext = anisoExt || getAnisotropyExt(gl);
    if (ext) {
      const maxAniso = Math.min(8, gl.getParameter(ext.MAX_TEXTURE_MAX_ANISOTROPY_EXT) || 1);
      gl.texParameterf(gl.TEXTURE_2D, ext.TEXTURE_MAX_ANISOTROPY_EXT, maxAniso);
    }

    handle.width = width;
    handle.height = height;
  }

  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  gl.texElementSubImage2D(gl.TEXTURE_2D, 0, 0, 0, element, { width, height });

  // Re-attach the WebGL texture handle so Three.js always tracks it without re-uploading
  const props = renderer.properties.get(handle.threeTexture);
  props.__webglTexture = handle.nativeGLTexture;
  props.__webglInit = true;
  handle.uploaded = true;

  // Reset Three.js cached texture slot cleanly
  renderer.state.bindTexture(gl.TEXTURE_2D, null);
  return true;
}

/**
 * Solves exact 2D planar projective homography mapping the element border-box
 * `(0,0) -> tl`, `(w,0) -> tr`, `(w,h) -> br`, `(0,h) -> bl` in CSS viewport pixels.
 * Returns a positive-determinant `DOMMatrix` with `m33 = 1, m44 = 1`.
 * Falls back to a clean 2D affine `DOMMatrix` if the quad is near-degenerate.
 */
export function computeQuadHomographyMatrix(w, h, tl, tr, br, bl) {
  const safeW = Math.max(1, w);
  const safeH = Math.max(1, h);

  // Compute projective coefficients mapping the unit square [0,1]^2 -> quad (tl, tr, br, bl)
  const x0 = tl.x, y0 = tl.y;
  const x1 = tr.x, y1 = tr.y;
  const x2 = br.x, y2 = br.y;
  const x3 = bl.x, y3 = bl.y;

  const dx1 = x1 - x2;
  const dx2 = x3 - x2;
  const dx3 = x0 - x1 + x2 - x3;
  const dy1 = y1 - y2;
  const dy2 = y3 - y2;
  const dy3 = y0 - y1 + y2 - y3;

  const det = dx1 * dy2 - dx2 * dy1;
  if (Math.abs(det) < 1e-3) {
    return computeAffineMatrix(safeW, safeH, tl, tr, bl);
  }

  const g = (dx3 * dy2 - dx2 * dy3) / det;
  const k = (dx1 * dy3 - dx3 * dy1) / det;

  // Guard against extreme perspective horizon fold-over (keep denominator > 0.15 across [0,1]^2)
  const minW = Math.min(1, 1 + g, 1 + k, 1 + g + k);
  if (!Number.isFinite(g) || !Number.isFinite(k) || minW < 0.2 || Math.abs(g) > 2.5 || Math.abs(k) > 2.5) {
    return computeAffineMatrix(safeW, safeH, tl, tr, bl);
  }

  const a = x1 - x0 + g * x1;
  const b = x3 - x0 + k * x3;
  const c = x0;
  const d = y1 - y0 + g * y1;
  const e = y3 - y0 + k * y3;
  const f = y0;

  // Scale input (x_css, y_css) -> (u = x/safeW, v = y/safeH)
  const invW = 1 / safeW;
  const invH = 1 / safeH;

  // Column-major 4x4 CSS DOMMatrix mapping (x, y, 0, 1) -> (x', y', 0, w')
  return new DOMMatrix([
    a * invW, d * invW, 0, g * invW,
    b * invH, e * invH, 0, k * invH,
    0,        0,        1, 0,
    c,        f,        0, 1
  ]);
}

export function computeAffineMatrix(w, h, tl, tr, bl) {
  const safeW = Math.max(1, w);
  const safeH = Math.max(1, h);
  const m = new DOMMatrix();
  m.a = (tr.x - tl.x) / safeW;
  m.b = (tr.y - tl.y) / safeW;
  m.c = (bl.x - tl.x) / safeH;
  m.d = (bl.y - tl.y) / safeH;
  m.e = tl.x;
  m.f = tl.y;
  return m;
}

export function syncElementTransform(canvas, el, matrix, caps, lastArr) {
  const arr = [
    matrix.m11, matrix.m12, matrix.m14,
    matrix.m21, matrix.m22, matrix.m24,
    matrix.m41, matrix.m42
  ];
  if (lastArr) {
    let changed = false;
    for (let i = 0; i < arr.length; i++) {
      const eps = i >= 6 ? 0.08 : 2e-5;
      if (Math.abs(arr[i] - lastArr[i]) > eps) {
        changed = true;
        break;
      }
    }
    if (!changed) return lastArr;
  }

  if (caps.usesSpecUpdateGeometry) {
    if (el.style.transform) {
      el.style.transform = '';
    }
    try {
      canvas.updateElementGeometry(el, { canvasTransform: matrix });
    } catch (_err) {
      // Transient timing errors before element layout is painted
    }
  } else if (caps.supportsNativeHIC) {
    if (typeof canvas.updateElementGeometry === 'function') {
      try {
        canvas.updateElementGeometry(el, { canvasTransform: matrix });
      } catch (_err) {
        // Legacy stub fallback
      }
    }
    el.style.transform = matrix.toString();
  } else {
    el.style.transform = matrix.toString();
  }
  return arr;
}

export function clearElementHitGeometry(canvas, el, caps) {
  if (caps.supportsNativeHIC && typeof canvas.clearElementGeometry === 'function') {
    try {
      canvas.clearElementGeometry(el);
    } catch (_err) {
      // Ignore if not yet registered
    }
  }
  if (!caps.usesSpecUpdateGeometry) {
    el.style.transform = 'translate3d(-9999px, -9999px, 0)';
  }
  el.style.pointerEvents = 'none';
  if (!el.hasAttribute('inert')) {
    el.setAttribute('inert', '');
  }
  if (!caps.supportsNativeHIC) {
    el.style.opacity = '0';
    el.style.visibility = 'hidden';
  }
}

export function activateElementHitGeometry(el, caps) {
  el.style.pointerEvents = 'auto';
  if (el.hasAttribute('inert')) {
    el.removeAttribute('inert');
  }
  if (!caps.supportsNativeHIC) {
    el.style.opacity = '1';
    el.style.visibility = 'visible';
  }
}

/**
 * Syncs `aria-invalid`, conditional `aria-describedby` error linking (`data-error`),
 * fallback `:user-invalid` class tracking via WeakMap, and debounced polite `aria-live`
 * error announcements (per modern-web-guidance `validate-input-after-interaction`).
 */
export function setupAccessibleValidation(root, announcerEl, onDirty) {
  const supportsUserInvalid =
    typeof CSS !== 'undefined' && typeof CSS.supports === 'function'
      ? CSS.supports('selector(:user-invalid)')
      : false;

  const dirtyState = new WeakMap();
  const flagged = new WeakSet();
  const announced = new WeakSet();
  let announceTimer = null;
  let announcedField = null;

  const linkError = (el, shown) => {
    const errorId = el.dataset.error;
    if (!errorId) return;
    const ids = (el.getAttribute('aria-describedby') || '')
      .split(/\s+/)
      .filter((id) => id && id !== errorId);
    if (shown) ids.push(errorId);
    if (ids.length) {
      el.setAttribute('aria-describedby', ids.join(' '));
    } else {
      el.removeAttribute('aria-describedby');
    }
  };

  const spokenText = (node) => {
    const copy = node.cloneNode(true);
    copy.querySelectorAll('[aria-hidden="true"]').forEach((n) => n.remove());
    return copy.textContent.replace(/\s+/g, ' ').trim();
  };

  const announceError = (el) => {
    if (!announcerEl) return;
    const errId = el.dataset.error;
    if (!errId) return;
    const errNode = document.getElementById(errId);
    if (!errNode) return;
    const labelText = el.labels && el.labels[0] ? `${spokenText(el.labels[0])}: ` : '';
    clearTimeout(announceTimer);
    announcerEl.textContent = '';
    announcedField = el;
    announceTimer = setTimeout(() => {
      announcerEl.textContent = `${labelText}${spokenText(errNode)}`;
    }, 500);
  };

  const isFieldUserInvalid = (el) => {
    if (supportsUserInvalid) {
      try {
        return el.matches(':user-invalid') || el.classList.contains('user-invalid-fallback');
      } catch (_err) {
        return el.classList.contains('user-invalid-fallback');
      }
    }
    return el.classList.contains('user-invalid-fallback');
  };

  const syncAria = (el, shouldAnnounce = false) => {
    if (!el || !el.matches || !el.matches('input, select, textarea')) return;
    const invalid = isFieldUserInvalid(el);
    if (invalid) {
      if (shouldAnnounce && !announced.has(el)) {
        announceError(el);
        announced.add(el);
      }
      el.setAttribute('aria-invalid', 'true');
      linkError(el, true);
      flagged.add(el);
    } else if (flagged.has(el) || el.getAttribute('aria-invalid') !== 'true') {
      el.setAttribute('aria-invalid', 'false');
      linkError(el, false);
      flagged.delete(el);
      announced.delete(el);
      if (announcedField === el && announcerEl) {
        clearTimeout(announceTimer);
        announcerEl.textContent = '';
      }
    }
  };

  // Start every field at aria-invalid="false" so screen readers do not announce empty required fields on load
  root.querySelectorAll('input, select, textarea').forEach((el) => {
    el.setAttribute('aria-invalid', 'false');
  });

  root.addEventListener(
    'input',
    (e) => {
      const el = e.target;
      if (!el.matches || !el.matches('input, select, textarea')) return;
      if (typeof el.setCustomValidity === 'function') {
        el.setCustomValidity('');
      }
      const st = dirtyState.get(el) || { interacted: false, blurred: false };
      st.interacted = true;
      dirtyState.set(el, st);
      if (el.checkValidity()) {
        el.classList.remove('user-invalid-fallback');
      } else if (!supportsUserInvalid && st.blurred) {
        el.classList.add('user-invalid-fallback');
      }
      syncAria(el, false);
      if (onDirty) onDirty(el);
    },
    true
  );

  root.addEventListener(
    'blur',
    (e) => {
      const el = e.target;
      if (!el.matches || !el.matches('input, select, textarea')) return;
      const st = dirtyState.get(el) || { interacted: false, blurred: false };
      st.blurred = true;
      dirtyState.set(el, st);
      if (st.interacted || el.value !== el.defaultValue) {
        if (!el.validity.valid) {
          el.classList.add('user-invalid-fallback');
        } else {
          el.classList.remove('user-invalid-fallback');
        }
        syncAria(el, true);
        if (onDirty) onDirty(el);
      }
    },
    true
  );

  root.addEventListener(
    'change',
    (e) => {
      const el = e.target;
      if (!el.matches || !el.matches('input, select, textarea')) return;
      syncAria(el, true);
      if (onDirty) onDirty(el);
    },
    true
  );

  return {
    markFormChecked(form) {
      let firstInvalid = null;
      const controls = form.querySelectorAll('input, select, textarea');
      controls.forEach((el) => {
        if (!el.willValidate) return;
        const ok = el.validity.valid && el.value.trim().length >= (el.minLength > 0 ? el.minLength : 0);
        if (!ok) {
          el.classList.add('user-invalid-fallback');
          announced.add(el);
          syncAria(el, false);
          if (!firstInvalid) firstInvalid = el;
        } else {
          el.classList.remove('user-invalid-fallback');
          syncAria(el, false);
        }
      });
      if (firstInvalid) {
        firstInvalid.focus();
      }
      if (onDirty) onDirty(form);
      return firstInvalid === null;
    }
  };
}
