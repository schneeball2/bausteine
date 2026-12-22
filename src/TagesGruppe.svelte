<script lang="ts">
	// Ein Tag in einer Liste (aus Quitt, seit 0.8.0): Überschrift („Heute“, „Gestern“, „Sa 1. Nov“,
	// `h2` nur mit dem Namen) und daneben rechts die Summe, darunter die Zeilen (in `li`, gern mit `WischZeile`) als Karte. Ohne
	// Sprung (zuklappen): Mit `weg` klappt der Tag weich zu (seine letzte Zeile klappt gerade nach
	// dem Wischen zu); verschwindet er, klappt er zu, wenn `geloescht()` stimmt (sonst, z. B. beim
	// Filtern, sofort); kommt er mit „Rückgängig“ zurück, gleitet er auf.
	//
	// Kein Bereich (`region`) je Tag: 14 Tage wären für VoiceOver 14 Bereiche; die Überschrift
	// reicht zum Springen. Die Karte trägt die Klasse der App (`karte`, Vorgabe `zeilenkarte`: Fläche, Ecken, Linien
	// zwischen den `li`). Summe: --tagesgruppe-summe-gewicht (600),
	// --tagesgruppe-summe-farbe (--text-3), Größe --groesse-13.
	import type { Snippet } from 'svelte';
	import { aufklappen, jetztZuklappen, zuklappen } from './zuklappen.js';

	let {
		titel,
		summe,
		summePlus = false,
		weg = false,
		geloescht = () => false,
		karte = 'zeilenkarte',
		children
	}: {
		titel: string;
		/** Rechts im Kopf, fertig geschrieben (ohne: keine Zahl) */
		summe?: string;
		/** Summe grün (z. B. mehr Einnahmen als Ausgaben) */
		summePlus?: boolean;
		/** Klappt jetzt weich zu (wird gleich entfernt) */
		weg?: boolean;
		/** Beim Entfernen: gelöscht (weich zuklappen) statt nur ausgeblendet */
		geloescht?: () => boolean;
		/** Klasse der Liste (`ul`) */
		karte?: string;
		children: Snippet;
	} = $props();

	let knoten: HTMLElement | undefined = $state();
	$effect(() => {
		if (weg && knoten) return jetztZuklappen(knoten);
	});
</script>

<section class="tag" bind:this={knoten} in:aufklappen out:zuklappen={{ wenn: geloescht }}>
	<div class="kopf">
		<h2>{titel}</h2>
		{#if summe}<span class="summe" class:plus={summePlus}>{summe}</span>{/if}
	</div>
	<ul class={karte}>{@render children()}</ul>
</section>

<style>
	.tag {
		display: flex;
		flex-direction: column;
		gap: 8px;
	}

	.kopf {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: 12px;
		padding: 0 6px;
	}

	h2 {
		margin: 0;
	}

	.summe {
		text-transform: none;
		letter-spacing: 0;
		font-weight: var(--tagesgruppe-summe-gewicht, 600);
		color: var(--tagesgruppe-summe-farbe, var(--text-3, #6b7069));
		font-family: var(--schrift, inherit);
		font-variant-numeric: tabular-nums;
		font-size: var(--groesse-13, 13px);
		white-space: nowrap;
	}

	.summe.plus {
		color: var(--gruen, #2e7d32);
	}
</style>
