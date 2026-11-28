/* Keeps links of older versions working (EDL_Tabs.html#atem, EDL_for_ATEM_…html, …) */
(function () {
  'use strict';
  var map = [
    [/EDL_Tabs\.html$/i, null],
    [/EDL_for_ATEM_live_production/i, 'live'],
    [/EDL_video_player_for_resolve|edl_review_player/i, 'player'],
    [/EDL_Offset_Editor|EDL_Color_Replace/i, 'editor'],
    [/EDL_converter|EDL_to_ardour|ardour_to_edl|fcpxml/i, 'convert'],
    [/ltc/i, 'ltc'],
    [/help\.html$/i, 'help']
  ];
  var path = location.pathname;
  var base = path.replace(/[^/]*$/, '').replace(/\/(legacy|nightly|beta)(\/ltc)?\/$/i, '/');
  var hash = location.hash || '';
  for (var i = 0; i < map.length; i++) {
    if (map[i][0].test(path)) {
      var target = map[i][1] ? '#' + map[i][1] + (location.search ? '?' + location.search.slice(1) : '') : hash;
      location.replace(base + 'app.html' + target);
      return;
    }
  }
  var link = document.getElementById('home');
  if (link) link.href = base + 'index.html';
})();
