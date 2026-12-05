export interface HerunterziehenOptionen {
	/** Griff oben im Blatt (`touch-action: none`) */
	griff: () => HTMLElement | null | undefined;
	/** Zu: nach dem Hinausgleiten */
	schliessen: () => void;
	/** Fest: folgt dem Finger nur zäh und bleibt offen */
	fest?: () => boolean;
	/** Beim Loslassen fragen, ob es zu darf (z. B. „Änderungen verwerfen?“) */
	darfZu?: () => boolean;
	/** Weitere Bereiche (CSS-Selektor), aus denen der Finger nicht zieht */
	ausnahmen?: string;
	/**
	 * Seit 0.5.0: Schon in den ersten Pixeln (vor der Entscheidung nach 8 px) den Finger halten, wenn
	 * er eindeutig nach unten geht und das Blatt ganz oben steht – dann zieht iOS den Inhalt nicht
	 * erst als Gummiband mit. Ohne (Standard) wie bisher.
	 */
	sofortHalten?: boolean;
}

export function herunterziehen(o: HerunterziehenOptionen): (blatt: HTMLElement) => () => void;

/**
 * Seit 0.5.0: Blatt sofort ohne Versatz hinstellen – bricht einen laufenden Zug ab und verwirft ein
 * noch ausstehendes Schließen. Beim (erneuten) Öffnen aufrufen, wenn das Blatt nicht in einem
 * `<dialog>` liegt (dort geschieht es von selbst).
 */
export function zuruecksetzen(blatt: HTMLElement): void;
