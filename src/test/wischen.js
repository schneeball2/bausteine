// Gesten für Klicktests (Playwright): wischen, lange drücken, tippen, am Griff ziehen, zoomen,
// Blatt herunterziehen und Berührungen Schritt für Schritt (auch zweiter Finger, touchcancel).
// Chromium: echte Touch-Ereignisse über CDP (der Browser entscheidet selbst, ob er scrollt);
// WebKit: Zeigerereignisse wie vom Finger nachgespielt (ohne echtes Scrollen). Typen: wischen.d.ts

/**
 * Bis der Übergang nach einem Seitenwechsel durch ist (lib/ui/uebergang.ts, knapp 0,3 s): Solange
 * nimmt das Bild des Übergangs alle Berührungen an, nicht die Seite darunter
 */
export async function uebergangAbwarten(page) {
	await page.waitForFunction(() =>
		document
			.getAnimations()
			.every((a) => !String(a.effect?.pseudoElement ?? '').startsWith('::view-transition'))
	);
}
/** Finger rechts auf die Zeile legen und um dx/dy ziehen, dann loslassen */
export async function wischen(page, zeile, dx, dy = 0, schritte = 10) {
	await uebergangAbwarten(page);
	const box = await zeile.boundingBox();
	if (!box) throw new Error('Zeile nicht sichtbar');
	const x = Math.round(box.x + box.width * 0.9);
	const y = Math.round(box.y + box.height / 2);
	const punkt = (i) => ({
		x: Math.round(x + (dx * i) / schritte),
		y: Math.round(y + (dy * i) / schritte)
	});
	if (page.context().browser()?.browserType().name() === 'chromium') {
		const cdp = await page.context().newCDPSession(page);
		const beruehren = (type, punkte) =>
			cdp.send('Input.dispatchTouchEvent', {
				type: type,
				touchPoints: punkte.map((p) => ({ ...p, id: 1 }))
			});
		await beruehren('touchStart', [punkt(0)]);
		for (let i = 1; i <= schritte; i++) await beruehren('touchMove', [punkt(i)]);
		await beruehren('touchEnd', []);
		await cdp.detach();
		// Wie ein Mensch kurz absetzen: Ein Tippen direkt nach einer Geste wertet Chromium als
		// „Geste stoppen“ und schickt keinen Klick
		await page.waitForTimeout(400);
		return;
	}
	const wege = Array.from({ length: schritte + 1 }, (_, i) => punkt(i));
	await page.evaluate((wege) => {
		const ziel = document.elementFromPoint(wege[0].x, wege[0].y);
		if (!ziel) throw new Error('Nichts unter dem Finger');
		const senden = (typ, p) =>
			ziel.dispatchEvent(
				new PointerEvent(typ, {
					pointerId: 7,
					pointerType: 'touch',
					isPrimary: true,
					clientX: p.x,
					clientY: p.y,
					bubbles: true,
					cancelable: true
				})
			);
		senden('pointerdown', wege[0]);
		for (const p of wege.slice(1)) senden('pointermove', p);
		senden('pointerup', wege[wege.length - 1]);
	}, wege);
	// Wie in Chromium kurz absetzen: Was nach der Geste zurückgleitet (Zeile, Blatt), steht dann
	// wieder an seinem Platz – sonst träfe die nächste Geste die falsche Stelle
	await page.waitForTimeout(400);
}
/** Finger lange (0,7 s) auf die Mitte legen, ohne zu bewegen – öffnet das Menü einer Zeile */
export async function langDruecken(page, ziel) {
	await uebergangAbwarten(page);
	const box = await ziel.boundingBox();
	if (!box) throw new Error('Nicht sichtbar');
	const p = { x: Math.round(box.x + box.width / 2), y: Math.round(box.y + box.height / 2) };
	if (page.context().browser()?.browserType().name() === 'chromium') {
		const cdp = await page.context().newCDPSession(page);
		await cdp.send('Input.dispatchTouchEvent', {
			type: 'touchStart',
			touchPoints: [{ ...p, id: 1 }]
		});
		await page.waitForTimeout(700);
		await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
		await cdp.detach();
	} else {
		await page.evaluate(async (p) => {
			const ziel = document.elementFromPoint(p.x, p.y);
			if (!ziel) throw new Error('Nichts unter dem Finger');
			const senden = (typ) =>
				ziel.dispatchEvent(
					new PointerEvent(typ, {
						pointerId: 8,
						pointerType: 'touch',
						isPrimary: true,
						clientX: p.x,
						clientY: p.y,
						bubbles: true,
						cancelable: true
					})
				);
			senden('pointerdown');
			await new Promise((fertig) => setTimeout(fertig, 700));
			senden('pointerup');
		}, p);
	}
	await page.waitForTimeout(400);
}
/** Mit dem Finger auf die Mitte eines Elements tippen (mit kurzer Pause davor, sonst ist es ein
 * Doppeltippen) */
export async function antippen(page, ziel) {
	await uebergangAbwarten(page);
	await page.waitForTimeout(400);
	const box = await ziel.boundingBox();
	if (!box) throw new Error('Nicht sichtbar');
	await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
}
/**
 * Am Griff (SortierListe) ziehen und knapp über dem Griff `ueber` loslassen – mit der Maus oder mit
 * dem Finger (nur Chromium: Berührungen über CDP). Ohne `touch-action: none` am Griff würde der
 * Browser beim Finger scrollen und das Ziehen abbrechen.
 */
export async function amGriffZiehen(page, griff, ueber, mit = 'maus') {
	await uebergangAbwarten(page);
	const a = await griff.boundingBox();
	const b = await ueber.boundingBox();
	if (!a || !b) throw new Error('Griff nicht sichtbar');
	const x = a.x + a.width / 2;
	const y = a.y + a.height / 2;
	const ziel = b.y + b.height / 2 - 12;
	if (mit === 'maus') {
		await page.mouse.move(x, y);
		await page.mouse.down();
		await page.mouse.move(x, ziel, { steps: 12 });
		await page.mouse.up();
		return;
	}
	const cdp = await page.context().newCDPSession(page);
	await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
	for (let i = 1; i <= 12; i++) {
		await cdp.send('Input.dispatchTouchEvent', {
			type: 'touchMove',
			touchPoints: [{ x, y: y + ((ziel - y) * i) / 12 }]
		});
	}
	await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
	await cdp.detach();
}
/** Zwei Finger um die Mitte des Elements auseinander (faktor > 1) oder zusammen ziehen */
export async function zweiFingerZoom(page, ziel, faktor, schritte = 10) {
	await uebergangAbwarten(page);
	const box = await ziel.boundingBox();
	if (!box) throw new Error('Nicht sichtbar');
	const mx = Math.round(box.x + box.width / 2);
	const my = Math.round(box.y + box.height / 2);
	const finger = (i) => {
		const d = 40 * (1 + ((faktor - 1) * i) / schritte);
		return [
			{ x: Math.round(mx - d), y: my, id: 1 },
			{ x: Math.round(mx + d), y: my, id: 2 }
		];
	};
	if (page.context().browser()?.browserType().name() === 'chromium') {
		const cdp = await page.context().newCDPSession(page);
		const beruehren = (type, touchPoints) =>
			cdp.send('Input.dispatchTouchEvent', { type: type, touchPoints });
		await beruehren('touchStart', finger(0));
		for (let i = 1; i <= schritte; i++) await beruehren('touchMove', finger(i));
		await beruehren('touchEnd', []);
		await cdp.detach();
		await page.waitForTimeout(400);
		return;
	}
	const wege = Array.from({ length: schritte + 1 }, (_, i) => finger(i));
	await page.evaluate((wege) => {
		const ziel = document.elementFromPoint(wege[0][0].x, wege[0][0].y);
		if (!ziel) throw new Error('Nichts unter den Fingern');
		const senden = (typ, p) =>
			ziel.dispatchEvent(
				new PointerEvent(typ, {
					pointerId: 10 + p.id,
					pointerType: 'touch',
					isPrimary: p.id === 1,
					clientX: p.x,
					clientY: p.y,
					bubbles: true,
					cancelable: true
				})
			);
		for (const p of wege[0]) senden('pointerdown', p);
		for (const schritt of wege.slice(1)) for (const p of schritt) senden('pointermove', p);
		for (const p of wege[wege.length - 1]) senden('pointerup', p);
	}, wege);
	await page.waitForTimeout(400);
}
/**
 * Berührungen Schritt für Schritt (seit 0.5.0). Jeder Schritt nennt die Finger, die danach liegen
 * (`{ id, x, y }`): neue setzen auf, bekannte bewegen sich, fehlende heben ab; `abbrechen: true`
 * beendet alle mit touchcancel; `warten` (ms) danach. Chromium: echte Berührungen über CDP (der
 * Browser scrollt selbst). WebKit kennt `new Touch` nicht – dort (und mit `nachbauen: true`) werden
 * touchstart/-move/-end/-cancel als `Event` mit `touches`/`changedTouches`/`targetTouches` (per
 * defineProperty) an das Element geschickt, das der Finger zuerst berührt hat. Nachgebaut heißt:
 * keine Zeigerereignisse (ein Griff mit pointerdown/-move/-up ist so nicht testbar – dafür `wischen`
 * in WebKit), kein Scrollen, und `cancelable` ist immer wahr (auf dem iPhone nicht, sobald der
 * Browser scrollt). Ergebnis: ob ein touchmove verhindert wurde (nur nachgebaut, sonst `null`).
 */
export async function beruehren(page, schritte, { nachbauen = false } = {}) {
	const echt = !nachbauen && page.context().browser()?.browserType().name() === 'chromium';
	let liegen = [];
	let verhindert = false;
	const cdp = echt ? await page.context().newCDPSession(page) : null;
	if (!echt) await page.evaluate(() => (window.__finger = { ziele: {} }));
	for (const schritt of schritte) {
		const jetzt = schritt.abbrechen ? [] : schritt.finger.map((f) => ({ ...f }));
		const neu = jetzt.filter((f) => !liegen.some((l) => l.id === f.id));
		const weg = liegen.filter((l) => !jetzt.some((f) => f.id === l.id));
		const bewegt = jetzt.filter((f) =>
			liegen.some((l) => l.id === f.id && (l.x !== f.x || l.y !== f.y))
		);
		if (cdp) {
			const punkte = (liste) => liste.map((f) => ({ x: f.x, y: f.y, id: f.id }));
			if (schritt.abbrechen) {
				await cdp.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
			} else {
				if (bewegt.length || (weg.length && jetzt.length)) {
					// Abgehobene Finger fehlen in der Liste: CDP lässt sie los
					await cdp.send('Input.dispatchTouchEvent', {
						type: 'touchMove',
						touchPoints: punkte(jetzt.filter((f) => !neu.includes(f)))
					});
				}
				if (neu.length)
					await cdp.send('Input.dispatchTouchEvent', {
						type: 'touchStart',
						touchPoints: punkte(jetzt)
					});
				if (weg.length && !jetzt.length)
					await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
			}
		} else {
			const ergebnis = await page.evaluate(
				({ jetzt, neu, weg, bewegt, abbrechen }) => {
					const z = window.__finger.ziele;
					for (const f of neu) {
						const ziel = document.elementFromPoint(f.x, f.y);
						if (!ziel) throw new Error('Nichts unter dem Finger');
						z[f.id] = ziel;
					}
					const beruehrung = (f) => ({
						identifier: f.id,
						target: z[f.id],
						clientX: f.x,
						clientY: f.y,
						pageX: f.x + scrollX,
						pageY: f.y + scrollY,
						screenX: f.x,
						screenY: f.y,
						radiusX: 10,
						radiusY: 10,
						rotationAngle: 0,
						force: 1
					});
					const liste = (fs) => {
						const l = fs.map(beruehrung);
						l.item = (i) => l[i] ?? null;
						return l;
					};
					let verhindert = false;
					const senden = (typ, geaendert) => {
						// Je berührtem Element ein Ereignis, wie im Browser
						const ziele = [...new Set(geaendert.map((f) => z[f.id]))];
						for (const ziel of ziele) {
							const e = new Event(typ, { bubbles: true, cancelable: true, composed: true });
							const dort = (fs) => fs.filter((f) => z[f.id] === ziel);
							for (const [name, wert] of [
								['touches', liste(jetzt)],
								['targetTouches', liste(dort(jetzt))],
								['changedTouches', liste(dort(geaendert))]
							])
								Object.defineProperty(e, name, { value: wert });
							ziel.dispatchEvent(e);
							if (typ === 'touchmove' && e.defaultPrevented) verhindert = true;
						}
					};
					if (neu.length) senden('touchstart', neu);
					if (bewegt.length) senden('touchmove', bewegt);
					if (weg.length) senden(abbrechen ? 'touchcancel' : 'touchend', weg);
					for (const f of weg) delete z[f.id];
					return verhindert;
				},
				{ jetzt, neu, weg, bewegt, abbrechen: !!schritt.abbrechen }
			);
			verhindert ||= ergebnis;
		}
		liegen = jetzt;
		if (schritt.warten) await page.waitForTimeout(schritt.warten);
	}
	await cdp?.detach();
	return echt ? null : verhindert;
}
/**
 * Blatt mit dem Finger um `dy` herunterziehen (seit 0.5.0), über `beruehren` – also nicht am Griff:
 * Der Finger beginnt in der Mitte von `ziel`, mit `griff` 24 px unter dem Griff, mit `von` an dieser
 * Stelle (px ab der linken oberen Ecke von `ziel`). `halten`: so lange (ms) still liegen lassen,
 * bevor der Finger abhebt; `zweiterFinger`: nach der Hälfte setzt ein zweiter Finger daneben auf;
 * `abbrechen`: endet mit touchcancel statt touchend.
 */
export async function blattZiehen(
	page,
	ziel,
	dy,
	{
		schritte = 10,
		halten = 0,
		zweiterFinger = false,
		abbrechen = false,
		nachbauen = false,
		griff = null,
		von = null
	} = {}
) {
	await uebergangAbwarten(page);
	const box = await ziel.boundingBox();
	if (!box) throw new Error('Nicht sichtbar');
	const g = griff ? await griff.boundingBox() : null;
	if (griff && !g) throw new Error('Griff nicht sichtbar');
	const x = Math.round(box.x + (von?.x ?? box.width / 2));
	const y = Math.round(
		von?.y !== undefined ? box.y + von.y : g ? g.y + g.height + 24 : box.y + box.height / 2
	);
	const ablauf = [{ finger: [{ id: 1, x, y }] }];
	for (let i = 1; i <= schritte; i++) {
		const finger = [{ id: 1, x, y: Math.round(y + (dy * i) / schritte) }];
		if (zweiterFinger && i > schritte / 2) finger.push({ id: 2, x: x + 60, y });
		ablauf.push({ finger, warten: 16 });
	}
	if (halten) ablauf[ablauf.length - 1].warten = halten;
	ablauf.push(abbrechen ? { finger: [], abbrechen: true } : { finger: [] });
	const verhindert = await beruehren(page, ablauf, { nachbauen });
	await page.waitForTimeout(400);
	return verhindert;
}
