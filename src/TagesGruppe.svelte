<script lang="ts">
	// Ein Tag in einer Liste (aus Quitt, seit 0.8.0): Überschrift („Heute“, „Gestern“, „Sa 1. Nov“)
	// mit der Summe rechts, darunter die Zeilen (in `li`, gern mit `WischZeile`) als Karte. Ohne
	// Sprung (zuklappen): Mit `weg` klappt der Tag weich zu (seine letzte Zeile klappt gerade nach
	// dem Wischen zu); verschwindet er, klappt er zu, wenn `geloescht()` stimmt (sonst, z. B. beim
	// Filtern, sofort); kommt er mit „Rückgängig“ zurück, gleitet er auf.
	//
	// Die Karte trägt die Klasse der App (`karte`, Vorgabe `zeilenkarte`: Fläche, Ecken, Linien
	// zwischen den `li`). Summe: --tagesgruppe-summe-gewicht (600), Größe --groesse-13.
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

<section
	class="tag"
	aria-label={titel}
	bind:this={knoten}
	in:aufklappen
	out:zuklappen={{ wenn: geloescht }}
>
	<h2>
		<span class="name">{titel}</span>
		{#if summe}<span class="summe" class:plus={summePlus}>{summe}</span>{/if}
	</h2>
	<ul class={karte}>{@render children()}</ul>
</section>

<style>
	.tag {
		display: flex;
		flex-direction: column;
		gap: 8px;
	}

	h2 {
		display: flex;
		justify-content: space-between;
		gap: 12px;
		padding: 0 6px;
	}

	.summe {
		text-transform: none;
		letter-spacing: 0;
		font-weight: var(--tagesgruppe-summe-gewicht, 600);
		font-family: var(--schrift);
		font-variant-numeric: tabular-nums;
		font-size: var(--groesse-13, 13px);
		white-space: nowrap;
	}

	.summe.plus {
		color: var(--gruen);
	}
</style>
