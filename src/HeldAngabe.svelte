<script lang="ts">
	// Eine Angabe im Fuß der `HeldKarte`: Marke („WANN“), darunter der Wert. Die Marke steht ohne
	// Tokens der App wie bisher in Schreibmaschinenschrift, Großbuchstaben und gesperrt; seit 0.7.0
	// setzt die App sie über --held-marke-… (z. B. leise wie Quitt: Textschrift, keine Versalien)
	import type { Snippet } from 'svelte';

	let { marke, children }: { marke: string; children: Snippet } = $props();
</script>

<span class="angabe"><span class="marke">{marke}</span>{@render children()}</span>

<style>
	.angabe {
		position: relative;
		display: flex;
		flex-direction: column;
		gap: 4px;
		min-width: 0;
	}

	.marke {
		font-family: var(--held-marke-schrift, var(--schrift-mono));
		font-size: var(--held-marke-groesse, var(--groesse-12, 12px));
		/* ohne Token: geerbt (wie bisher) */
		font-weight: var(--held-marke-gewicht);
		letter-spacing: var(--held-marke-sperrung, 0.08em);
		text-transform: var(--held-marke-versalien, uppercase);
		opacity: var(--held-marke-deckkraft, 0.85);
	}
</style>
