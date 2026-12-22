// Zuklappen und Aufklappen ohne Sprung (aus Quitt, seit 0.8.0): Ein Element wird weich so niedrig
// wie nichts und nimmt dabei den Abstand (`gap`) seiner Liste und seine Trennlinie mit – wird es
// danach entfernt, bewegt sich nichts mehr. Dauer aus `--dauer-klein` der App (sonst 0,2 s, wie
// das Zusammenklappen in WischZeile), Kurve überall cubicOut. Mit „Bewegung reduzieren“ sofort, ohne Gleiten.
import { cubicOut } from 'svelte/easing';
import { geradeZurueckgeholt } from './zurueckgeholt.js';

/** Dauer in ms: `--dauer-klein` der App (s oder ms), sonst 200 */
export function klappDauer() {
	if (typeof document === 'undefined') return 200;
	const wert = getComputedStyle(document.documentElement).getPropertyValue('--dauer-klein').trim();
	const zahl = Number.parseFloat(wert);
	if (!Number.isFinite(zahl)) return 200;
	return wert.endsWith('ms') ? zahl : zahl * 1000;
}

/**
 * Stil bei `t` (1 = offen, 0 = zu): Höhe, Trennlinie und Deckkraft gehen gegen 0, der Rand unten
 * gegen minus den Abstand der Liste – zu nimmt das Element keinen Platz mehr ein.
 * @param {number} t
 * @param {import('./zuklappen').KlappMasse} m
 */
export function klappStil(t, m) {
	/** @param {number} n */
	const z = (n) => Math.round(n * 100) / 100;
	return [
		`height: ${z(t * m.hoehe)}px`,
		`min-height: 0`,
		`margin-bottom: ${z(-m.luecke + t * (m.unten + m.luecke))}px`,
		`border-top-width: ${z(t * m.linie)}px`,
		`opacity: ${z(t)}`,
		`overflow: hidden`
	].join('; ');
}

const ruhig = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Abstand (row-gap) der Liste, in der das Element steht – Hüllen mit `display: contents` zählen nicht
 * @param {Element} knoten
 */
function luecke(knoten) {
	let eltern = knoten.parentElement;
	while (eltern && getComputedStyle(eltern).display === 'contents') eltern = eltern.parentElement;
	if (!eltern) return 0;
	const stil = getComputedStyle(eltern);
	if (!/flex|grid/.test(stil.display)) return 0;
	return Number.parseFloat(stil.rowGap) || 0;
}

/**
 * Wie das Element jetzt steht
 * @param {HTMLElement} knoten
 * @returns {import('./zuklappen').KlappMasse}
 */
function masse(knoten) {
	const stil = getComputedStyle(knoten);
	return {
		hoehe: knoten.offsetHeight,
		linie: Number.parseFloat(stil.borderTopWidth) || 0,
		unten: Number.parseFloat(stil.marginBottom) || 0,
		luecke: luecke(knoten)
	};
}

/**
 * Svelte-Übergang beim Entfernen (`out:zuklappen`): klappt weich zu, wenn `wenn()` beim Entfernen
 * stimmt (z. B. gelöscht – ein Filter blendet dagegen sofort aus).
 * @param {HTMLElement} knoten
 * @param {{ wenn?: () => boolean }} [einstellung]
 * @returns {import('svelte/transition').TransitionConfig}
 */
export function zuklappen(knoten, { wenn = () => true } = {}) {
	if (ruhig() || !wenn()) return { duration: 0 };
	const m = masse(knoten);
	return { duration: klappDauer(), easing: cubicOut, css: (t) => klappStil(t, m) };
}

/**
 * Svelte-Übergang beim Erscheinen (`in:aufklappen`): gleitet auf, wenn gerade etwas mit
 * „Rückgängig“ zurückkam (wie die Zeile in WischZeile) – beim Laden steht alles einfach da.
 * @param {HTMLElement} knoten
 * @param {{ wenn?: () => boolean }} [einstellung]
 * @returns {import('svelte/transition').TransitionConfig}
 */
export function aufklappen(knoten, { wenn = geradeZurueckgeholt } = {}) {
	if (ruhig() || !wenn()) return { duration: 0 };
	const m = { ...masse(knoten), unten: 0 };
	return { duration: klappDauer(), easing: cubicOut, css: (t) => klappStil(t, m) };
}

/**
 * Ein stehendes Element jetzt zuklappen (es wird gleich entfernt, z. B. der Tag, dessen letzte
 * Zeile gerade zuklappt). Zurück kommt ein Aufklappen, falls es doch bleibt.
 * @param {HTMLElement} knoten
 * @returns {() => void}
 */
export function jetztZuklappen(knoten) {
	if (ruhig()) return () => {};
	const m = masse(knoten);
	/** @param {number} t */
	const stil = (t) =>
		Object.fromEntries(
			klappStil(t, m)
				.split('; ')
				.map((teil) => {
					const [name, wert] = teil.split(': ');
					return [name.replace(/-(\w)/g, (_, b) => b.toUpperCase()), wert];
				})
		);
	const animation = knoten.animate([stil(1), stil(0)], {
		duration: klappDauer(),
		// dieselbe Kurve wie die Übergänge (cubicOut)
		easing: 'cubic-bezier(0.33, 1, 0.68, 1)',
		fill: 'forwards'
	});
	return () => {
		animation.reverse();
		animation.onfinish = () => animation.cancel();
	};
}

/**
 * Beginnt eine WischZeile nach dem Löschen zuzuklappen? Für `ontransitionrun` am Element, das die
 * WischZeile direkt enthält (z. B. ihr `li`): true = sie klappt zu, false = sie klappt wieder auf
 * (Löschen ging schief), undefined = etwas anderes. Abgelesen an der Höhe ihrer Wurzel, die sie
 * dafür von Hand auf 0 setzt.
 * @param {TransitionEvent} e
 * @returns {boolean | undefined}
 */
export function wischKlappt(e) {
	const wurzel = /** @type {Element | null} */ (e.currentTarget)?.firstElementChild;
	if (e.propertyName !== 'height' || !wurzel || e.target !== wurzel) return undefined;
	return /** @type {HTMLElement} */ (wurzel).style.height === '0px';
}

/**
 * Zeilen, die gerade zuklappen, nach einem neuen Stand der Liste: Was nicht mehr da ist, ist
 * angekommen (true); was noch da ist, bleibt nur, solange es nicht angekommen ist.
 * @param {ReadonlyMap<string, boolean>} klappend
 * @param {readonly string[]} da Kennungen, die noch in der Liste stehen
 * @returns {Map<string, boolean>}
 */
export function klappendNachfuehren(klappend, da) {
	const noch = new Set(da);
	const neu = new Map();
	for (const [id, angekommen] of klappend) {
		if (!noch.has(id)) neu.set(id, true);
		else if (!angekommen) neu.set(id, false);
	}
	return neu;
}

/**
 * Eine Zeile meldet: sie klappt zu (true, noch nicht angekommen) oder doch wieder auf (false)
 * @param {ReadonlyMap<string, boolean>} klappend
 * @param {string} id
 * @param {boolean} zu
 * @returns {Map<string, boolean>}
 */
export function klappenGemeldet(klappend, id, zu) {
	const neu = new Map(klappend);
	if (zu) neu.set(id, false);
	else neu.delete(id);
	return neu;
}
