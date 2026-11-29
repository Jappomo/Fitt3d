/* ---------- default avatar + boot ---------- */
async function loadDefaultAvatar() {
  try {
    const av = await defaultAvatarEntry(); if (!av) throw new Error('no avatar in manifest');
    if (!S.defaultBuf) S.defaultBuf = await fetchAsset(av.file);
    if (window.fittSplash) window.fittSplash.set(68);
    return await loadCharacter(av.file.split('/').pop(), S.defaultBuf.slice(0), true);
  } catch (e) { console.warn('default avatar unavailable', e); return false; }
}

