// Shared modern web UI helpers: dialog light-dismiss fallback, toast notifications, ARIA validation sync

export function initDialogLightDismiss() {
  if ("closedBy" in HTMLDialogElement.prototype) return;

  const isOutside = (event, dialog) => {
    const r = dialog.getBoundingClientRect();
    return event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom;
  };

  for (const dialog of document.querySelectorAll('dialog[closedby="any"]')) {
    let pressedOutside = false;
    dialog.addEventListener("pointerdown", (e) => {
      pressedOutside = isOutside(e, dialog);
    });
    dialog.addEventListener("pointerup", (e) => {
      if (pressedOutside && isOutside(e, dialog)) {
        dialog.close();
      }
      pressedOutside = false;
    });
  }
}

export function initAriaValidation(root = document) {
  const linkError = (el, shown) => {
    const errorId = el.dataset.error;
    if (!errorId) return;
    const ids = (el.getAttribute("aria-describedby") || "")
      .split(/\s+/)
      .filter((id) => id && id !== errorId);
    if (shown) ids.push(errorId);
    if (ids.length) el.setAttribute("aria-describedby", ids.join(" "));
    else el.removeAttribute("aria-describedby");
  };

  let announcer = document.getElementById("aria-validation-announcer");
  if (!announcer) {
    announcer = document.createElement("div");
    announcer.id = "aria-validation-announcer";
    announcer.setAttribute("aria-live", "polite");
    announcer.className = "visually-hidden";
    document.body.append(announcer);
  }

  let announceTimer;
  let announcedField;
  const flagged = new WeakSet();
  const announced = new WeakSet();
  const dirtyState = new WeakMap();
  const supportsUserInvalid = typeof CSS !== "undefined" && CSS.supports("selector(:user-invalid)");

  const spokenText = (node) => {
    const copy = node.cloneNode(true);
    copy.querySelectorAll('[aria-hidden="true"]').forEach((n) => n.remove());
    copy.querySelectorAll('[role="img"][aria-label]').forEach((n) => {
      n.replaceWith(`${n.getAttribute("aria-label")}: `);
    });
    return copy.textContent.replace(/\s+/g, " ").trim();
  };

  const announceError = (el) => {
    const error = document.getElementById(el.dataset.error);
    if (!error) return;
    const label = el.labels?.[0] ? `${spokenText(el.labels[0])}: ` : "";
    clearTimeout(announceTimer);
    announcer.textContent = "";
    announcedField = el;
    announceTimer = setTimeout(() => {
      announcer.textContent = label + spokenText(error);
    }, 450);
  };

  const syncAria = (el, announce = false) => {
    if (!el || !el.matches?.("input, select, textarea")) return;
    let invalid = false;
    if (supportsUserInvalid) {
      invalid = el.matches(":user-invalid");
    } else {
      const state = dirtyState.get(el);
      invalid = Boolean(state?.hasBlurred && state?.hasInteracted && !el.validity.valid);
      el.classList.toggle("user-invalid-fallback", invalid);
      el.classList.toggle("user-valid-fallback", Boolean(state?.hasBlurred && state?.hasInteracted && el.validity.valid));
    }

    if (invalid) {
      if (announce && !announced.has(el)) {
        announceError(el);
        announced.add(el);
      }
      el.setAttribute("aria-invalid", "true");
      linkError(el, true);
      flagged.add(el);
    } else if (flagged.has(el) || el.getAttribute("aria-invalid") !== "true") {
      el.setAttribute("aria-invalid", "false");
      linkError(el, false);
      flagged.delete(el);
      announced.delete(el);
      if (announcedField === el) {
        clearTimeout(announceTimer);
        announcer.textContent = "";
      }
    }
  };

  root.querySelectorAll("input, select, textarea").forEach((el) => syncAria(el));

  root.addEventListener(
    "blur",
    (e) => {
      const el = e.target;
      if (el?.matches?.("input, select, textarea")) {
        const state = dirtyState.get(el) || { hasInteracted: false, hasBlurred: false };
        state.hasBlurred = true;
        dirtyState.set(el, state);
      }
      syncAria(el, true);
    },
    true,
  );

  root.addEventListener("input", (e) => {
    const el = e.target;
    if (el?.matches?.("input, select, textarea")) {
      const state = dirtyState.get(el) || { hasInteracted: false, hasBlurred: false };
      state.hasInteracted = true;
      dirtyState.set(el, state);
      if (el.hasAttribute("aria-invalid")) syncAria(el);
    }
  });

  root.addEventListener(
    "change",
    (e) => {
      const el = e.target;
      if (el?.matches?.("input, select, textarea")) {
        const state = dirtyState.get(el) || { hasInteracted: false, hasBlurred: false };
        state.hasInteracted = true;
        dirtyState.set(el, state);
      }
      syncAria(el, true);
    },
    true,
  );

  root.addEventListener(
    "invalid",
    (e) => {
      const el = e.target;
      if (el?.matches?.("input, select, textarea")) {
        dirtyState.set(el, { hasInteracted: true, hasBlurred: true });
        announced.add(el);
      }
      syncAria(el);
    },
    true,
  );

  root.addEventListener(
    "reset",
    (e) => {
      setTimeout(() => {
        for (const el of e.target.elements || []) {
          dirtyState.delete(el);
          el.classList?.remove("user-invalid-fallback", "user-valid-fallback");
          syncAria(el);
        }
      });
    },
    true,
  );
}

export function createToastManager() {
  let region = document.querySelector(".toast-region");
  if (!region) {
    region = document.createElement("div");
    region.className = "toast-region";
    region.setAttribute("role", "region");
    region.setAttribute("aria-label", "系統通知");
    document.body.append(region);
  }

  let liveRegion = document.getElementById("toast-live-region");
  if (!liveRegion) {
    liveRegion = document.createElement("div");
    liveRegion.id = "toast-live-region";
    liveRegion.setAttribute("aria-live", "polite");
    liveRegion.className = "visually-hidden";
    document.body.append(liveRegion);
  }

  const announce = (text) => {
    if (typeof document.ariaNotify === "function") {
      document.ariaNotify(text);
    } else {
      liveRegion.textContent = "";
      requestAnimationFrame(() => {
        liveRegion.textContent = text;
      });
    }
  };

  const supportsPopover = Object.hasOwn(HTMLElement.prototype, "popover");

  return {
    show(message, { variant = "info", duration = 4200 } = {}) {
      // Avoid hiding toasts behind an open modal dialog
      if (document.querySelector("dialog[open]:modal")) {
        announce(message);
        return;
      }

      const id = `toast-${crypto.randomUUID()}`;
      const toast = document.createElement("div");
      toast.id = id;
      toast.className = `toast-item toast-${variant}`;
      if (supportsPopover) {
        toast.setAttribute("popover", "manual");
      }

      const textSpan = document.createElement("span");
      textSpan.className = "toast-message";
      textSpan.textContent = message;

      const closeBtn = document.createElement("button");
      closeBtn.type = "button";
      closeBtn.className = "toast-close";
      closeBtn.setAttribute("aria-label", "關閉通知");
      closeBtn.textContent = "×";

      toast.append(textSpan, closeBtn);
      region.append(toast);

      let timerId;
      let closed = false;

      const dismiss = (restoreFocus = false) => {
        if (closed) return;
        closed = true;
        clearTimeout(timerId);
        const focusedInside = toast.contains(document.activeElement);
        toast.classList.add("is-leaving");
        const removeNode = () => {
          if (supportsPopover && toast.matches?.(":popover-open")) {
            try {
              toast.hidePopover();
            } catch {
              // ignore
            }
          }
          toast.remove();
          if (restoreFocus && focusedInside) {
            const nextBtn = region.querySelector(".toast-close");
            if (nextBtn) nextBtn.focus();
          }
        };
        if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
          removeNode();
        } else {
          setTimeout(removeNode, 200);
        }
      };

      const scheduleAutoDismiss = () => {
        if (duration <= 0) return;
        clearTimeout(timerId);
        timerId = setTimeout(() => {
          if (toast.contains(document.activeElement)) {
            scheduleAutoDismiss();
            return;
          }
          dismiss(false);
        }, duration);
      };

      closeBtn.addEventListener("click", () => dismiss(true));
      toast.addEventListener("focusin", () => clearTimeout(timerId));
      toast.addEventListener("focusout", () => scheduleAutoDismiss());

      if (supportsPopover) {
        try {
          toast.showPopover();
        } catch {
          // fallback: already visible in DOM
        }
      }

      announce(message);
      scheduleAutoDismiss();
    },
  };
}
