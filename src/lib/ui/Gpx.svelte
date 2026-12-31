<script lang="ts">
  let { id }: { id: string } = $props()
</script>
<a class="btn plain" href="gpx/{id}.gpx" download="could-jog-it-{id}.gpx">Download route</a>
