/**
 * Signale une erreur directement sur le champ concerné (comme les formulaires Microsoft / Meta) :
 * bordure rouge, message sous le champ, focus et défilement jusqu'au champ.
 * Le message disparaît dès que l'utilisateur corrige la valeur.
 *
 * Le champ est retrouvé par le texte de son <label> (début du libellé, sans tenir compte de la
 * casse ni de l'astérisque) ou par son placeholder ; à défaut, un message toast est affiché.
 */
import { toast } from 'sonner';

const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\*/g, '').trim().toLowerCase();

function findControl(root: ParentNode, target: string): HTMLElement | null {
  const t = norm(target);
  // 1. par libellé
  for (const label of Array.from(root.querySelectorAll('label'))) {
    if (!norm(label.textContent || '').startsWith(t)) continue;
    const forId = label.getAttribute('for');
    if (forId) { const el = document.getElementById(forId); if (el) return el; }
    const inLabel = label.querySelector('input,select,textarea') as HTMLElement | null;
    if (inLabel) return inLabel;
    let n: Element | null = label.parentElement;
    for (let depth = 0; n && depth < 3; depth++, n = n.parentElement) {
      const c = n.querySelector('input:not([type=hidden]),select,textarea') as HTMLElement | null;
      if (c) return c;
    }
  }
  // 2. par placeholder ou nom accessible
  for (const el of Array.from(root.querySelectorAll('input,select,textarea')) as HTMLElement[]) {
    const ph = el.getAttribute('placeholder') || el.getAttribute('aria-label') || '';
    if (ph && norm(ph).startsWith(t)) return el;
  }
  return null;
}

export function clearFieldErrors(root: ParentNode = document) {
  root.querySelectorAll('[data-field-error]').forEach(el => el.remove());
  root.querySelectorAll('[aria-invalid="true"]').forEach(el => el.removeAttribute('aria-invalid'));
}

export function fieldError(target: string, message: string): void {
  const root: ParentNode = document.querySelector('[role="dialog"]') ?? document;
  clearFieldErrors(root);
  const control = findControl(root, target);
  if (!control) { toast.error(message); return; }

  control.setAttribute('aria-invalid', 'true');
  const msg = document.createElement('p');
  msg.setAttribute('data-field-error', '');
  msg.setAttribute('role', 'alert');
  msg.className = 'field-error-msg';
  msg.textContent = message;
  const id = `err-${Math.random().toString(36).slice(2, 8)}`;
  msg.id = id;
  control.setAttribute('aria-describedby', id);
  // Le message se place sous le bloc du champ (sous la ligne pour les articles)
  const anchor = (control.closest('[data-field]') as HTMLElement) ?? control;
  anchor.insertAdjacentElement('afterend', msg);

  const clear = () => {
    control.removeAttribute('aria-invalid');
    control.removeAttribute('aria-describedby');
    msg.remove();
    control.removeEventListener('input', clear);
    control.removeEventListener('change', clear);
  };
  control.addEventListener('input', clear);
  control.addEventListener('change', clear);
  control.scrollIntoView({ block: 'center', behavior: 'smooth' });
  (control as HTMLInputElement).focus({ preventScroll: true });
}
