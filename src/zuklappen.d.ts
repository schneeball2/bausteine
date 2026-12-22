import type { TransitionConfig } from 'svelte/transition';

/** Maße zu Beginn: Höhe, Trennlinie oben, Rand unten (margin-bottom), Abstand der Liste */
export interface KlappMasse {
	hoehe: number;
	linie: number;
	unten: number;
	luecke: number;
}

/** Dauer in ms: `--dauer-klein` der App, sonst 200 */
export function klappDauer(): number;
/** Stil bei `t` (1 = offen, 0 = zu) */
export function klappStil(t: number, m: KlappMasse): string;
/** `out:zuklappen` – weich zu, wenn `wenn()` beim Entfernen stimmt */
export function zuklappen(
	knoten: HTMLElement,
	einstellung?: { wenn?: () => boolean }
): TransitionConfig;
/** `in:aufklappen` – gleitet auf, wenn gerade etwas zurückgeholt wurde */
export function aufklappen(
	knoten: HTMLElement,
	einstellung?: { wenn?: () => boolean }
): TransitionConfig;
/** Ein stehendes Element jetzt zuklappen; zurück kommt das Aufklappen */
export function jetztZuklappen(knoten: HTMLElement): () => void;
/** Für `ontransitionrun` am Element um eine WischZeile: true zu, false wieder auf, sonst undefined */
export function wischKlappt(e: TransitionEvent): boolean | undefined;
/** Klappende Zeilen nach einem neuen Stand der Liste (`da`: Kennungen, die noch stehen) */
export function klappendNachfuehren(
	klappend: ReadonlyMap<string, boolean>,
	da: readonly string[]
): Map<string, boolean>;
/** Eine Zeile meldet: zu (true) oder wieder auf (false) */
export function klappenGemeldet(
	klappend: ReadonlyMap<string, boolean>,
	id: string,
	zu: boolean
): Map<string, boolean>;
