<script lang="ts">
  let { id }: { id: string } = $props()
</script>
<a class="btn" href="gpx/{id}.gpx" download="could-jog-it-{id}.gpx">Download GPX</a>
<p>For a Garmin: open Garmin Connect, then Training & Planning, Courses, Import, and pick the file. Send the course to your watch and start a run with it.</p>
<p class="quiet">The same file works with Strava and most other watches.</p>
<style>p { margin: .7rem 0 0 } p + p { margin-top: .3rem }</style>
