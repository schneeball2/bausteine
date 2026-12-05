import type { Locator, Page } from '@playwright/test';
/**
 * Bis der Übergang nach einem Seitenwechsel durch ist (lib/ui/uebergang.ts, knapp 0,3 s): Solange
 * nimmt das Bild des Übergangs alle Berührungen an, nicht die Seite darunter
 */
export declare function uebergangAbwarten(page: Page): Promise<void>;
/** Finger rechts auf die Zeile legen und um dx/dy ziehen, dann loslassen */
export declare function wischen(
	page: Page,
	zeile: Locator,
	dx: number,
	dy?: number,
	schritte?: number
): Promise<void>;
/** Finger lange (0,7 s) auf die Mitte legen, ohne zu bewegen – öffnet das Menü einer Zeile */
export declare function langDruecken(page: Page, ziel: Locator): Promise<void>;
/** Mit dem Finger auf die Mitte eines Elements tippen (mit kurzer Pause davor, sonst ist es ein
 * Doppeltippen) */
export declare function antippen(page: Page, ziel: Locator): Promise<void>;
/**
 * Am Griff (SortierListe) ziehen und knapp über dem Griff `ueber` loslassen – mit der Maus oder mit
 * dem Finger (nur Chromium: Berührungen über CDP). Ohne `touch-action: none` am Griff würde der
 * Browser beim Finger scrollen und das Ziehen abbrechen.
 */
export declare function amGriffZiehen(
	page: Page,
	griff: Locator,
	ueber: Locator,
	mit?: 'maus' | 'finger'
): Promise<void>;
/** Zwei Finger um die Mitte des Elements auseinander (faktor > 1) oder zusammen ziehen */
export declare function zweiFingerZoom(
	page: Page,
	ziel: Locator,
	faktor: number,
	schritte?: number
): Promise<void>;
export interface Finger {
	id: number;
	x: number;
	y: number;
}
export interface BeruehrungsSchritt {
	/** Finger, die nach diesem Schritt liegen: neue setzen auf, fehlende heben ab */
	finger: Finger[];
	/** Alle Finger mit touchcancel beenden */
	abbrechen?: boolean;
	/** Danach so viele ms warten */
	warten?: number;
}
/**
 * Berührungen Schritt für Schritt (seit 0.5.0): Chromium echt über CDP, sonst (WebKit, oder mit
 * `nachbauen`) nachgebaute Touch-Ereignisse – ohne Zeigerereignisse (Griff so nicht testbar), ohne
 * Scrollen, `cancelable` immer wahr. Ergebnis: ob ein touchmove verhindert wurde (nur nachgebaut,
 * sonst `null`).
 */
export declare function beruehren(
	page: Page,
	schritte: BeruehrungsSchritt[],
	optionen?: { nachbauen?: boolean }
): Promise<boolean | null>;
/**
 * Blatt mit dem Finger um `dy` herunterziehen (seit 0.5.0), nicht am Griff: Start in der Mitte von
 * `ziel`, mit `griff` 24 px darunter, mit `von` an dieser Stelle (px ab links oben in `ziel`).
 * `halten` ms still vor dem Abheben, `zweiterFinger` setzt nach der Hälfte einen zweiten Finger
 * auf, `abbrechen` endet mit touchcancel.
 */
export declare function blattZiehen(
	page: Page,
	ziel: Locator,
	dy: number,
	optionen?: {
		schritte?: number;
		halten?: number;
		zweiterFinger?: boolean;
		abbrechen?: boolean;
		nachbauen?: boolean;
		griff?: Locator;
		von?: { x?: number; y?: number };
	}
): Promise<boolean | null>;
