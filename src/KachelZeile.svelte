<script lang="ts">
	// Eine Zeile mit Symbolkachel (aus Quitt, seit 0.8.0): links das Symbol auf einer Kachel in
	// einer Farbe (`farbe`, Fläche leicht getönt; Punkt am Eck mit `neu`), daneben der Titel
	// einzeilig (sonst „…“) und leise die Unterzeile, rechts groß der Wert und leise eine zweite
	// Zeile. Das Symbol bringt die App als Snippet mit (jede App hat ihr eigenes Symbol-Bauteil).
	// `href` macht die Zeile zum Link, `onclick` zum Knopf, sonst ist sie ein `div` (dann darf `ende`
	// einen eigenen Knopf tragen, z. B. „Zurückholen“). Übrige Attribute (`data-…`, `aria-…`,
	// `class`) landen an der Zeile.
	//
	// Aussehen aus den Tokens der App, ohne sie wie in Quitt: --kachelzeile-abstand (13px 16px),
	// --kachelzeile-hoehe (Mindesthöhe, keine), --kachelzeile-kachel (44px), --kachelzeile-ecken
	// (--radius-kachel, 12px), --kachelzeile-toenung (13%), --kachelzeile-titel-gewicht (700),
	// --kachelzeile-unter-groesse (--groesse-14), --kachelzeile-leise-gewicht (600, Titel und Wert mit `art="leise"`),
	// --kachelzeile-wert-schrift (--schrift-titel), --kachelzeile-wert-gewicht (800),
	// --kachelzeile-wert-groesse (--groesse-20), --kachelzeile-wert-breite (normal, font-stretch),
	// --kachelzeile-wert-sperrung (-0.01em), --kachelzeile-zweit-gewicht (600), --kachelzeile-plus
	// (--gruen), --kachelzeile-gedrueckt (--karte-2). Farben der App (--text-2, --text-3, --akzent,
	// --karte) mit festen Rückfallwerten.
	import type { Snippet } from 'svelte';
	import type { HTMLAttributes } from 'svelte/elements';

	let {
		titel,
		unter,
		wert,
		zweit,
		farbe = 'var(--text-3, #6b7069)',
		grund,
		art = 'normal',
		zweitPlus = false,
		zeilen = 1,
		neu = false,
		neuText = 'neu',
		href,
		onclick,
		symbol,
		ende,
		class: klasse = '',
		...rest
	}: {
		titel: string;
		/** Leise Unterzeile („Joana hat bezahlt“) */
		unter?: string;
		/** Rechts groß, z. B. der Betrag */
		wert?: string;
		/** Rechts leise darunter: Text oder ein Snippet (z. B. eine Marke) */
		zweit?: string | Snippet;
		/** Farbe von Symbol und Tönung der Kachel (CSS) */
		farbe?: string;
		/** Eigene Fläche der Kachel statt der Tönung (CSS) */
		grund?: string;
		/** leise: Titel und Wert gedämpft (Ausgleich); plus: Wert grün (Einnahme) */
		art?: 'normal' | 'leise' | 'plus';
		/** Zweite Zeile grün */
		zweitPlus?: boolean;
		/**
		 * Höchstens so viele Zeilen Titel (1: einzeilig mit „…“; mehr: an der Silbe getrennt, danach
		 * „…“; 0: ganz, z. B. „Auslandskrankenversicherung Joana und Thomas“)
		 */
		zeilen?: number;
		/** Punkt am Eck der Kachel, für VoiceOver „, neu“ */
		neu?: boolean;
		neuText?: string;
		href?: string;
		onclick?: (e: MouseEvent) => void;
		symbol: Snippet;
		/** Ganz rechts nach dem Wert (Chip, Knopf) */
		ende?: Snippet;
		class?: string;
	} & Omit<HTMLAttributes<HTMLElement>, 'onclick' | 'class'> = $props();
</script>

{#snippet inhalt()}
	<span class="kz-kachel" class:neu style:--kz-farbe={farbe} style:--kz-grund={grund}
		>{@render symbol()}</span
	>
	<span class="kz-text">
		<span
			class="kz-titel"
			class:umbruch={zeilen !== 1}
			class:begrenzt={zeilen > 1}
			style:--kz-zeilen={zeilen > 1 ? zeilen : undefined}
			>{titel}{#if neu}<span class="kz-unsichtbar">, {neuText}</span>{/if}</span
		>
		{#if unter}<span class="kz-unter">{unter}</span>{/if}
	</span>
	{#if wert !== undefined || zweit !== undefined}
		<span class="kz-rechts">
			{#if wert !== undefined}<b class="kz-wert">{wert}</b>{/if}
			{#if typeof zweit === 'function'}{@render zweit()}
			{:else if zweit}<span class="kz-zweit" class:plus={zweitPlus}>{zweit}</span>{/if}
		</span>
	{/if}
	{#if ende}{@render ende()}{/if}
{/snippet}

{#if href}
	<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- href kommt fertig aus der App -->
	<a class="kachelzeile {art} {klasse}" {href} {onclick} {...rest}>{@render inhalt()}</a>
{:else if onclick}
	<button class="kachelzeile {art} {klasse}" type="button" {onclick} {...rest}
		>{@render inhalt()}</button
	>
{:else}
	<div class="kachelzeile {art} {klasse}" {...rest}>{@render inhalt()}</div>
{/if}

<style>
	.kachelzeile {
		display: flex;
		align-items: center;
		gap: 12px;
		width: 100%;
		box-sizing: border-box;
		min-height: var(--kachelzeile-hoehe, 0);
		padding: var(--kachelzeile-abstand, 13px 16px);
		border: 0;
		background: none;
		color: inherit;
		font: inherit;
		text-align: left;
		text-decoration: none;
	}

	a.kachelzeile,
	button.kachelzeile {
		cursor: pointer;
		transition: background var(--dauer-antwort, 0.1s);
	}

	a.kachelzeile:active,
	button.kachelzeile:active {
		background: var(--kachelzeile-gedrueckt, var(--karte-2, rgb(0 0 0 / 0.05)));
	}

	.kz-kachel {
		position: relative;
		flex: none;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: var(--kachelzeile-kachel, 44px);
		height: var(--kachelzeile-kachel, 44px);
		border-radius: var(--kachelzeile-ecken, var(--radius-kachel, 12px));
		color: var(--kz-farbe);
		background: var(
			--kz-grund,
			color-mix(in srgb, var(--kz-farbe) var(--kachelzeile-toenung, 13%), transparent)
		);
	}

	.kz-kachel.neu::after {
		content: '';
		position: absolute;
		top: -3px;
		right: -3px;
		width: 12px;
		height: 12px;
		border-radius: 50%;
		background: var(--akzent, #2f7d4f);
		box-shadow: 0 0 0 2.5px var(--karte, #fff);
	}

	.kz-unsichtbar {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
	}

	.kz-text {
		flex: 1;
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 2px;
	}

	.kz-titel,
	.kz-unter {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	/* Mehr als eine Zeile: an der Silbe getrennt (lang der Seite), sonst Wortumbruch */
	.kz-titel.umbruch {
		white-space: normal;
		overflow-wrap: break-word;
		-webkit-hyphens: auto;
		hyphens: auto;
	}

	.kz-titel.begrenzt {
		display: -webkit-box;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: var(--kz-zeilen);
		line-clamp: var(--kz-zeilen);
	}

	.kz-titel {
		font-weight: var(--kachelzeile-titel-gewicht, 700);
		font-size: var(--groesse-17, 17px);
	}

	.kz-unter {
		font-size: var(--kachelzeile-unter-groesse, var(--groesse-14, 14px));
		color: var(--text-3, #6b7069);
	}

	.kz-rechts {
		flex: none;
		display: flex;
		flex-direction: column;
		align-items: flex-end;
		gap: 3px;
		text-align: right;
		white-space: nowrap;
	}

	.kz-wert {
		font-family: var(--kachelzeile-wert-schrift, var(--schrift-titel, inherit));
		font-weight: var(--kachelzeile-wert-gewicht, 800);
		font-size: var(--kachelzeile-wert-groesse, var(--groesse-20, 20px));
		font-stretch: var(--kachelzeile-wert-breite, normal);
		font-variant-numeric: tabular-nums;
		letter-spacing: var(--kachelzeile-wert-sperrung, -0.01em);
	}

	.kz-zweit {
		font-family: var(--schrift, inherit);
		font-variant-numeric: tabular-nums;
		font-size: var(--groesse-13, 13px);
		font-weight: var(--kachelzeile-zweit-gewicht, 600);
		color: var(--text-3, #6b7069);
	}

	.kz-zweit.plus,
	.plus .kz-wert {
		color: var(--kachelzeile-plus, var(--gruen, #2e7d32));
	}

	.leise .kz-titel {
		color: var(--text-2, #4a4f49);
		font-weight: var(--kachelzeile-leise-gewicht, 600);
	}

	.leise .kz-wert {
		font-weight: var(--kachelzeile-leise-gewicht, 600);
		color: var(--text-3, #6b7069);
	}
</style>
