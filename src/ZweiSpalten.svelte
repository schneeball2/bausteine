<script lang="ts">
	// Zwei Spalten auf breiten Bildschirmen (ab 1000 px, iPad quer): links `links`, rechts `rechts`,
	// der `kopf` (Titel der Seite) über rechts – mit `fest` steht links still (sticky, volle Höhe bis
	// über die Leiste, z. B. die Karte) und nur rechts scrollt, sonst über beiden Spalten.
	// Schmaler (iPhone, iPad hochkant) sind alle Hüllen `display: contents`: Kopf, links, rechts
	// stehen untereinander in der Seite wie ohne diesen Baustein – nichts verschiebt sich.
	// Die Grenze steht auch in zweispalten.js (BREIT_AB, für Seiten, die breit anderes zeigen) –
	// gleich halten. Gemeinsam für Reise-App und Tricount (Repo bausteine): unten bis über die
	// Leiste (`--ueber-leiste`) bzw. das Schwebende (`--ueber-unten`) der App.
	// Mit `rechtsFest` (seit 0.6.0, Luft und Kinder seit 0.6.1) umgekehrt: links scrollt mit der Seite (lange Liste, Herunterziehen,
	// Nachladen und der klebende Kopf der App hängen am Seiten-Scroll), rechts bleibt stehen – `kopf`
	// steht dann über rechts und klebt mit. Passt rechts nicht auf den Bildschirm, scrollt die
	// rechte Spalte für sich (bis über das Schwebende unten).
	import type { Snippet } from 'svelte';
	import type { Attachment } from 'svelte/attachments';
	import { MediaQuery } from 'svelte/reactivity';
	import { BREIT_AB } from './zweispalten.js';

	let {
		kopf,
		links,
		rechts,
		fest = false,
		rechtsFest = false
	}: {
		kopf?: Snippet;
		/** Ohne `links` bleibt die Seite einspaltig (z. B. ohne Reise oder Gruppe) */
		links?: Snippet;
		rechts?: Snippet;
		/** Links steht still in voller Höhe (Karte), rechts scrollt die Seite */
		fest?: boolean;
		/**
		 * Rechts (mit `kopf` darüber) bleibt stehen, links scrollt die Seite; ist rechts länger als der
		 * Bildschirm, scrollt die rechte Spalte für sich. Nur breit (ab 1000 px) und nur mit `links`.
		 * Zusammen mit `fest` stehen beide Spalten (dann scrollt nur noch rechts für sich).
		 */
		rechtsFest?: boolean;
	} = $props();

	// Klebt rechts, steht es unter dem Kopf: dessen Höhe als --kopf-hoehe an die Hülle (schmal ist der
	// Kopf `display: contents` und misst 0 – dort wird sie nicht gebraucht). Ändert sich die Höhe
	// (auch beim ersten Messen), springt rechts sofort an die neue Stelle – gleiten soll es nur,
	// wenn der kleine Titel der App (--titelleiste) erscheint.
	// Gemessen wird nur, wenn rechts wirklich klebt: mit `rechtsFest`, mit `links` und breit
	const breit = new MediaQuery(`min-width: ${BREIT_AB}px`);
	const kopfMessen: Attachment<HTMLElement> = (element) => {
		const huelle = element.parentElement;
		if (!huelle) return;
		const messen = () => {
			const hoehe = `${element.offsetHeight}px`;
			if (huelle.style.getPropertyValue('--kopf-hoehe') === hoehe) return;
			huelle.dataset.ohneGleiten = '';
			huelle.style.setProperty('--kopf-hoehe', hoehe);
			void huelle.offsetHeight;
			delete huelle.dataset.ohneGleiten;
		};
		const beobachter = new ResizeObserver(messen);
		beobachter.observe(element);
		messen();
		return () => {
			beobachter.disconnect();
			huelle.style.removeProperty('--kopf-hoehe');
		};
	};
</script>

<div class="zwei-spalten" class:geteilt={!!links} class:fest class:rechts-fest={rechtsFest}>
	{#if kopf}<div class="spalte-kopf" {@attach rechtsFest && links && breit.current && kopfMessen}>
			{@render kopf()}
		</div>{/if}
	{#if links}<div class="spalte-links">{@render links()}</div>{/if}
	{#if rechtsFest}
		<!-- Innere Hülle: hält die Kinder in voller Höhe, die Spalte scrollt -->
		<div class="spalte-rechts"><div class="rechts-innen">{@render rechts?.()}</div></div>
	{:else}
		<div class="spalte-rechts">{@render rechts?.()}</div>
	{/if}
</div>

<style>
	.zwei-spalten,
	.spalte-kopf,
	.spalte-links,
	.spalte-rechts,
	.rechts-innen {
		display: contents;
	}

	@media (min-width: 1000px) {
		/* Die Seite darf breiter werden als --inhalt-max */
		:global(.seite:has(> .zwei-spalten.geteilt)) {
			max-width: var(--breit-max);
		}

		.zwei-spalten.geteilt {
			display: grid;
			grid-template-columns: minmax(0, 1fr) min(560px, 46%);
			grid-template-rows: auto 1fr;
			grid-template-areas: 'kopf kopf' 'links rechts';
			gap: 16px 24px;
			align-items: start;
		}

		.zwei-spalten.geteilt.fest,
		.zwei-spalten.geteilt.rechts-fest {
			grid-template-areas: 'links kopf' 'links rechts';
		}

		.geteilt > .spalte-kopf,
		.geteilt > .spalte-links,
		.geteilt > .spalte-rechts {
			display: flex;
			flex-direction: column;
			gap: 16px;
			min-width: 0;
		}

		/* Was auf dem iPhone bis an den Rand reicht (Filter), endet hier an der Spalte */
		.geteilt > .spalte-rechts {
			--rand-seite: 0px;
		}

		.spalte-kopf {
			grid-area: kopf;
		}

		.spalte-links {
			grid-area: links;
		}

		.spalte-rechts {
			grid-area: rechts;
		}

		/* Steht still: oben wie der Inhalt (unter dem kleinen Titel, wenn er steht), unten bis über die
		   Leiste; was darin liegt, füllt die Spalte (die Karte über --karte-hoehe) */
		.fest > .spalte-links {
			--spalte-oben: calc(env(safe-area-inset-top, 0px) + 20px + var(--titelleiste, 0px));
			position: sticky;
			top: var(--spalte-oben);
			height: calc(100dvh - var(--spalte-oben) - var(--ueber-leiste, var(--ueber-unten, 0px)));
			border-radius: var(--radius, 22px);
			overflow: hidden;
			/* Erscheint der kleine Titel, rückt die Karte weich darunter statt zu springen */
			transition:
				top var(--dauer-klein, 0.2s) var(--feder, ease),
				height var(--dauer-klein, 0.2s) var(--feder, ease);
		}

		/* Rechts steht still: der Kopf oben wie der Inhalt (unter dem kleinen Titel, wenn er steht),
		   darunter rechts mit eigener Höhe bis über das Schwebende unten. Rechts hat Luft für Schatten:
		   rechts und unten --rechts-luft, links höchstens den leeren Spaltenabstand (24 px), oben
		   --rechts-luft-oben (Standard: --rechts-luft, höchstens 16 px – der Abstand zum Kopf). So
		   verdeckt die Luft weder die linke Spalte noch den Kopf, und gescrollter Inhalt gleitet nicht
		   über den Kopf. Ein gleich großer negativer Rand hält den Inhalt an seiner Stelle, sonst
		   schnitte die scrollende Spalte die Schatten der Karten ab. */
		.geteilt.rechts-fest {
			--spalte-oben: calc(env(safe-area-inset-top, 0px) + 20px + var(--titelleiste, 0px));
			--rechts-luft-wert: var(--rechts-luft, 12px);
			--rechts-luft-oben-wert: var(--rechts-luft-oben, min(var(--rechts-luft-wert), 16px));
			--rechts-luft-links-wert: min(var(--rechts-luft-wert), 24px);
			--rechts-oben: calc(
				var(--spalte-oben) + var(--kopf-hoehe, 0px) + 16px - var(--rechts-luft-oben-wert)
			);
		}

		.geteilt.rechts-fest > .spalte-kopf {
			position: sticky;
			top: var(--spalte-oben);
		}

		.geteilt.rechts-fest > .spalte-rechts {
			position: sticky;
			top: var(--rechts-oben);
			box-sizing: border-box;
			max-height: calc(100dvh - var(--rechts-oben) - var(--ueber-leiste, var(--ueber-unten, 0px)));
			margin: calc(-1 * var(--rechts-luft-oben-wert)) calc(-1 * var(--rechts-luft-wert))
				calc(-1 * var(--rechts-luft-wert)) calc(-1 * var(--rechts-luft-links-wert));
			padding: var(--rechts-luft-oben-wert) var(--rechts-luft-wert) var(--rechts-luft-wert)
				var(--rechts-luft-links-wert);
			overflow-y: auto;
			-webkit-overflow-scrolling: touch;
		}

		/* Trägt die Kinder wie sonst die Spalte selbst (Spalte mit 16 px Abstand), schrumpft aber nie:
		   Die Spalte hat eine Höchsthöhe und scrollt, die Kinder (auch mit overflow: hidden) behalten
		   ihre volle Höhe */
		.geteilt.rechts-fest > .spalte-rechts > .rechts-innen {
			display: flex;
			flex-direction: column;
			flex-shrink: 0;
			gap: 16px;
			min-width: 0;
		}

		.geteilt.rechts-fest > .spalte-rechts > .rechts-innen > :global(*) {
			flex-shrink: 0;
		}

		.geteilt.rechts-fest > .spalte-kopf,
		.geteilt.rechts-fest > .spalte-rechts {
			transition:
				top var(--dauer-klein, 0.2s) var(--feder, ease),
				max-height var(--dauer-klein, 0.2s) var(--feder, ease);
		}

		.geteilt.rechts-fest:global([data-ohne-gleiten]) > .spalte-kopf,
		.geteilt.rechts-fest:global([data-ohne-gleiten]) > .spalte-rechts {
			transition: none;
		}

		@media (prefers-reduced-motion: reduce) {
			.fest > .spalte-links,
			.geteilt.rechts-fest > .spalte-kopf,
			.geteilt.rechts-fest > .spalte-rechts {
				transition: none;
			}
		}

		.zwei-spalten.fest > .spalte-links > :global(*) {
			--karte-hoehe: 100%;
			flex: 1;
			min-height: 0;
			margin: 0;
		}
	}
</style>
