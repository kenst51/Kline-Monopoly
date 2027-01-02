// DOM measurements run on layout changes, never through a per-frame .NET call.
export function mountGameUi(viewport, cameraRig, core) {
    const root = viewport.closest('.game-3d-root');
    let frame = 0;
    let disposed = false;
    let signature = '';
    let modal = null;
    let returnFocus = null;
    const measure = () => {
        frame = 0;
        if (disposed) return;
        const height = window.visualViewport?.height || window.innerHeight;
        root?.style.setProperty('--game-height', `${height}px`);
        const mobile = window.matchMedia('(max-width: 900px)').matches;
        const insets = mobile ? {left:0,right:0,top:0,bottom:0} : {
            left: (root?.querySelector('.hud-left-stack')?.getBoundingClientRect().width || 0) + 24,
            right: 10, top: 120,
            bottom: (root?.querySelector('.hud-bottom-dock')?.getBoundingClientRect().height || 0) + 20
        };
        const size = core._getSize();
        const next = JSON.stringify([size, insets]);
        if (signature !== next) {
            signature = next;
            core.handleResize();
            cameraRig.resize(insets);
        }
    };
    const schedule = () => { if (!disposed && !frame) frame = requestAnimationFrame(measure); };
    const observer = new ResizeObserver(schedule);
    [root, viewport, root?.querySelector('.hud-left-stack'), root?.querySelector('.hud-bottom-dock')]
        .filter(Boolean).forEach(el => observer.observe(el));
    window.addEventListener('resize', schedule);
    window.visualViewport?.addEventListener('resize', schedule);

    // Trap focus in the top dialog and restore it when the dialog closes.
    const focusable = el => [...el.querySelectorAll('button:not(:disabled), a[href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex="0"]')]
        .filter(node => node.getClientRects().length);
    const watchModal = () => {
        const dialogs = document.querySelectorAll('.modal-backdrop');
        const next = dialogs.length ? dialogs[dialogs.length - 1] : null;
        if (next === modal) return;
        if (!modal && next) returnFocus = document.activeElement;
        modal = next;
        if (modal) {
            const box = modal.querySelector('.modal-box, .card-dialog');
            box?.setAttribute('role', 'dialog');
            box?.setAttribute('aria-modal', 'true');
            const title = box?.querySelector('h2, .drawn-card-title');
            if (title) box.setAttribute('aria-label', title.textContent.trim());
            (focusable(modal)[0] || box)?.focus({preventScroll:true});
        } else if (returnFocus?.isConnected) {
            returnFocus.focus({preventScroll:true});
            returnFocus = null;
        }
    };
    const mutations = new MutationObserver(watchModal);
    mutations.observe(document.body, {childList:true,subtree:true});
    const trap = e => {
        if (!modal || e.key !== 'Tab') return;
        const items = focusable(modal);
        if (!items.length) { e.preventDefault(); return; }
        const first = items[0], last = items[items.length - 1];
        if (e.shiftKey && (document.activeElement === first || !modal.contains(document.activeElement))) {
            e.preventDefault();last.focus();
        } else if (!e.shiftKey && (document.activeElement === last || !modal.contains(document.activeElement))) {
            e.preventDefault();first.focus();
        }
    };
    document.addEventListener('keydown', trap, true);
    watchModal();measure();
    return () => {
        disposed = true;
        cancelAnimationFrame(frame);
        observer.disconnect();mutations.disconnect();
        window.removeEventListener('resize', schedule);
        window.visualViewport?.removeEventListener('resize', schedule);
        document.removeEventListener('keydown', trap, true);
    };
}
