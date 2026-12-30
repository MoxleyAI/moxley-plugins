/* Moxley home: the page script.

   PAGE-TO-SERVER CONTRACT, version 1. The home server implements exactly this.

   1. Files. home.html loads home.css, home.js, fonts.css and the three logo files
      (moxley-logo-small-dark.svg, moxley-logo-small-light.svg, moxley-logo-icon.svg) by relative address from its
      own folder. The page asks no other host for anything, with one exception: the Guides
      window frames https://www.moxleyai.com/guides (2026-12-11), and the server's page
      header allows that one site as a frame, nothing else.

   2. First paint. home.html ships as
          <html lang="en" data-mode="light" data-layout="top" data-rail="closed">
      The server may rewrite the two values data-mode="light|dark" and data-layout="top|side"
      when it serves home.html, to the saved look and menu position. Nothing else in the file
      is rewritten. This script applies the saved settings from data.json as well.

   3. Data. One request: GET data.json (relative address, so it sits beside home.html),
      answered with JSON:
        {
          "home": <the dict home_data.read_home() returns for the business folder>,
          "settings": {"menu": "top" | "side", "look": "dark" | "light"},
          "actions": {
            "settings":    <address>,   saves both settings
            "open_url":    <address>,   opens an address in the computer's own browser
            "open_folder": <address>,   opens a project folder in Finder or File Explorer
            "open_claude": <address>,   starts a new Claude Code chat on a project folder
            "open_field_app": <address> opens a field app address a shared folder's entry names
            "post_words":  <address>,   saves a post's words (POST, section 12)
            "post_create": <address>,   starts a draft for an empty calendar slot (POST, section 12)
            "draft_done":  <address>    takes one waiting draft off the list (POST, the drafts section)
          },
          "addon_pages": {
            "<add-on id>": {"state": "activated" | "bought-not-installed" | "not-activated",
                            "url": <address to frame> or null,
                            "card": null or {"projects": [{"id", "name", "path", "rel", "stage",
                                     "needs_you", "status", "dashboard", "field_app"}],
                                     "count", "truncated", "timed_out"},
                            "sample": <address of the sample page> or null,
                            "samples": [{"id", "label", "url"}]   one per sample business,
                                     the first being "sample"; [] when the add-on names none,
                            "page": <address of the page file the business folder's manifest
                                     names for this add-on (home_pages), or null; for a
                                     `show: own` entry's page, its /linked/ address>,
                            "entry": <12 hex characters: the `show: own` entry that page
                                     belongs to>, absent otherwise}
          }
        }
      home.home_pages is {"<add-on id>": {"file", "project"}}: the page file's name and the "id"
      of the project whose folder holds it, or null. It never holds a path.
      "dashboards" (optional) is {"<project id>": <address of the page that project's own
      `dashboard:` manifest line names>}. Section 13 says which dashboard a project opens.
      "dashboard_builds" (optional) is {"<project id>": {"build", "allow"}}: two addresses, each
      with its key, for a project whose entry also names the script that writes that page (section 14).
      "linked" (optional) is a list, one entry per folder shared with this person:
        {"id": 12 hex characters, "name", "via": text or null,
         "modules": [{"id": <add-on id>, "url": <address of that module's page>}],
         "field_app": [{"n": <link number>, "name"}]}
      It never holds a folder or a field app address.
      A missing "settings" value means the default: menu "top", look "dark". A missing action
      means the page cannot do that thing; it says so in a short note and changes nothing.

   4. Actions. The five actions below are GETs. The two writes of section 12, post_words and
      post_create, draft_done in the drafts section, and the two of section 14 are the only POSTs the server takes; every other address answers GET and HEAD
      only. Each address in "actions" already carries its own key. The page never edits what the server put in
      the address: it parses it with new URL(address, location.href) and adds its own values
      with searchParams.set, then sends GET with fetch, same origin, no body. These values:
        settings     menu=top|side and look=dark|light, always both
        open_url     url=<the full https://www.moxleyai.com/... address>; the page sends
                     no other address
        open_folder  id=<a project's "id", or a construction item's "id", from the home data>;
                     never a path. The server finds the folder by reading its own data.
        open_claude  id=<the same "id">; never a path. The browser pane drops claude:// links
                     a page opens itself, so every "Open in Claude" button asks the server,
                     which hands claude://code/new?folder=<that folder> to the computer.
        open_field_app  e=<a "linked" entry's "id"> and n=<one of its field_app "n">; never an
                     address. The server looks the address up and opens it in the browser.
      An action answers 204 when it worked. Any other answer, or no answer, shows the person
      a short "did not work" note.

   5. Add-ons. The menu holds one link per entry of home.addons. When addon_pages has an entry
      for the add-on, its "state" wins over home.addons[].state; with no entry the page uses
      home.addons[].state with url and sample null. "Marker" below is home.addons[].marker, the
      file an add-on's project folders hold (job.json for Construction); the server runs no
      card for an add-on without one, and a bridge only when the add-on list marks it "one_page"
      and names one (Training, whose one page covers the whole company), so its card stays null
      and its url is null unless that bridge gave an address. The menu lists the add-ons in the add-on
      list's own order: Construction, Marketing, Training.
        page set (any state)     the link (#<add-on id>, and #<add-on id>/<anything>) opens page,
                                 live, in a new frame with merlin-home=1 and look=<light|dark>
                                 added: no banner, not inert, no tour, no switch. Its menu link
                                 is lit like an activated add-on and its Settings link reads the
                                 add-on's "open" words; the Settings pill keeps the plugin's own
                                 state. The page is served sandboxed, with no origin of its own,
                                 so when the look changes the home posts {type:"merlin-home", v:1,
                                 look:"<look>"} to it with target "*"; the message carries only
                                 the look. The project whose "id" is home.home_pages[<add-on
                                 id>].project has that tab as its dashboard (section 13). This
                                 wins over every row below.
        activated, url set       the link opens url in a frame, with merlin-home=1 and
                                 look=<light|dark> added to its query. When the look changes
                                 the home posts {type:"merlin-home", v:1, look:"<look>"} to the
                                 frame, aimed at the frame address's own origin.
        activated, card set      the link opens the add-on's page of project cards in the home
                                 (#<add-on id>). A card opens that project's dashboard address in a
                                 new frame (#<add-on id>/<project id>), the same query added, or the
                                 default dashboard (section 13) while it has no address. Its
                                 "Field app" button is a plain link to the card's field_app address.
                                 Folders holding the marker file then show only there, never on
                                 Projects. With card projects and no regular ones, an empty address
                                 and the logo open #<add-on id>.
        activated, url null, with a marker
                                 the link opens a list page in the home (empty when there is no
                                 card).
        activated, url null, no marker
                                 the link opens the sample exactly as for an add-on that is not
                                 activated, under an "is on" banner instead. Its menu link is lit
                                 like any activated add-on.
        not activated, or bought but not installed
                                 the link opens sample in a frame, greyed out and switched off
                                 (inert), under a banner. The sample address gets the same
                                 merlin-home=1 and look values. An add-on with sample null and
                                 url null gets no menu link and no Plugins card.
      With two or more samples the banner carries a switch, one button per sample, labelled
      with its "label". The choice lives in the address only and is never saved: #<add-on id>
      is the first sample, #<add-on id>/<sample id> any of them, and an unknown sample id shows
      the first. A click changes the address with location.replace, so no Back step is added,
      and the chosen sample opens in a new frame.
      A new frame element is made every time a plugin page opens; one is never reused.
      An add-on's "sample_pages" (a list of names, from its definition) makes a shown
      sample, whichever one is showing, move through those pages by itself every 5 seconds, by location.replace on the
      frame to <sample address>#<name>, so no Back step is added. It stands still when the
      computer asks for reduced motion.

   6. Addresses the page opens itself: #projects, #project/<name>, #settings,
      #<add-on id> and #<add-on id>/<sample id> inside the home (#jobs lands on #construction;
      an address the home does not know shows Projects), and #shared/<entry id>/<add-on id>.
      Moving between them never reloads the page.

   7. Shared with you. With "linked" entries, the side menu gets a "Shared with you" section
      below the add-on links: one row per entry (its first letter and its name), under it one
      link per module (labelled with the add-on's label) and one per field app link (its name).
      The top menu gets one "Shared" button that opens the same rows in a short list. A module
      link opens #shared/<entry id>/<add-on id>: its "url" in a new frame, exactly as a page
      from the business folder (merlin-home=1 and look added, the look message with target
      "*", not inert, no tour), under a bar naming "<entry name> · <label>", "Shared through
      <via>" and where it is read from. A field app link calls open_field_app. With no entries
      neither the section nor the button shows. A module that is not an add-on's page (an image
      library beside a dashboard) carries its own "label", used instead of an add-on's (none
      since 2026-12-06). An entry with `show: own` is never listed here: its page opens as the
      add-on's own tab, framed like a page from the business folder, under the key
      own|<entry id>|<add-on id>. A frame gets no allow attribute: full screen goes through the
      home (section 11).

   8. Switching pages from inside a shared page. A page from a shared folder may post
      {type: "merlin-open-page", v: 1, page: <module id>} to the home (target "*", since it has
      no origin). The home takes it only when e.source is the window of the frame it opened
      itself for a shared page, and only to open another module of that same entry, by going
      to #shared/<entry id>/<module id>. Nothing else in the message is read; no address in a
      message is ever followed.

   9. Photos for a shared or own page. A page from a linked folder has no origin of its own, and
      the Claude app's browser pane blocks every network request such a page makes (measured
      2026-12-04), so it asks the home: {type: "merlin-media", v: 1, id: <number or short text>,
      path: <a path relative to the entry's photo folder, parts joined by "/">}. Taken only from
      the current shared or own frame's window, with origin "null" (sections 8 to 10). The home builds the address itself, from its own folder
      id and that frame's entry id: /h/<id>/linked/<entry id>/media/<each part encoded>, and
      refuses an empty part, ".", "..", a backslash or a control character. It fetches that
      address from its own origin (no redirect followed), at most MEDIA_RUN at once and
      MEDIA_WAIT waiting, and of those at most one video (a path ending .mp4) at once, and posts
      back {type: "merlin-media", v: 1, id, ok: true, contentType, bytes: <ArrayBuffer>} for a
      200 answer typed image/jpeg, image/png or image/webp, or video/mp4 for a .mp4 path, else
      {type: "merlin-media", v: 1, id, ok: false}, target "*", and only while that same frame is
      still the one shown. The server decides which photos exist; the home only carries them.

  10. Saving a file for a shared or own page. The page's frame cannot start a download, so it
      asks: {type: "merlin-download", v: 1, id, path}, taken exactly as in section 9. The home
      builds the same /media/ address, fetches it (only while the person has just clicked, as
      navigator.userActivation says; one download at a time, a second while one runs refused;
      at most SAVE_MAX for one frame), and only if the answer is a 200 of a section 9 type that
      matches the name (video/mp4 for .mp4 only) and that same frame is still the one shown,
      saves it under the file's own name, cleaned (no folder, control or
      direction character, nothing Windows or macOS refuses, at most 120 characters). It posts
      back {type: "merlin-download", v: 1, id, ok}. No name or address in a message is used.
      Every fetch of sections 9 and 10 gives up after MEDIA_TIMEOUT (a photo) or VIDEO_TIMEOUT (a
      video, a download), so a file that never arrives frees its lane.

  11. Full screen for a shared or own page. {type: "merlin-fullscreen", v: 1, on: true | false},
      taken as in section 9. With on true, and only while the person has just clicked, the home
      shows its own frame box (#framewrap) full screen, with its own "Exit full screen" button;
      on false leaves full screen. Each change, and each refusal, is posted back as
      {type: "merlin-fullscreen", v: 1, on: <whether the box is full screen now>}, target "*".
      Leaving the page leaves full screen.

  12. The post window over the Marketing calendar. The Marketing tab's own page (frame key
      marketing|own, a page from the business folder, or own|<entry>|marketing, a `show: own`
      entry's page; never a sample, a shared page or another add-on) draws its calendar board in
      a frame of its own, so the home takes {type: "merlin-preview", v: 1, ...} with origin "null"
      from that page's window or from a window whose parent is that window (the board), one level
      only. Two messages come in:
        {ready: true, cards: [...], stages: [...]}  the board's cards in calendar order, each
                 {key, n, date, time, ch, chName, format, topic, stage, result, warn, links}, and
                 its stage ladder [{name, color}]. Every field is type checked and cut to size, a
                 card with a bad key or date is dropped, a colour that is not #rrggbb is grey, and
                 a link is kept only as https:// text, never opened. Drawn with textContent only.
        {open: <card key>}  only right after the person clicked (navigator.userActivation). The
                 home answers {ack: <card key>, ok: true} to the sender and opens the window.
      When the window closes the home posts {closed: <card key>} to the board, target "*", so it
      can put focus back on that card. A card key is <YYYY-MM-DD>-<channel code>-<n>.
      The window reads GET post/<card key>.json beside home.html: the card's posts, each with its
      words, its pictures and videos (route addresses under post/<card key>/media/, nothing else
      is loaded) and a hash ("base") of the words as read. It shows the stage in the board's own
      colour, the channel and surface switches, previous and next card, and close (Esc, the close
      button, a scrim click; focus goes back to the frame). The words save when the box loses
      focus, never by a button:
        post_words   POST with card=, post= and base= set by searchParams on the action's address,
                     the words as the body, Content-Type text/plain;charset=utf-8. A 409 means the
                     file changed since it was read: the window shows the file's words, unsaved.
        post_create  for a card with no post, its first words, with card=, plat= (from the card's
                     channel code: ig, fb or li) and when=. It makes a draft and its record; later
                     saves go through post_words.
      A Pub card's words are read only, and so is every card until the board's ready message
      says its stage. #marketing/post/<card key> opens the Marketing page on its calendar
      (#calendar added to the page address) with the window on that card; a click on a card sets
      that address with history.replaceState, and close sets #marketing back the same way. When
      drawn, window.MERLIN_PREVIEW_READY is {card, posts: [{id, chars, media}]}, for a chat's
      check.

  13. Every project has a dashboard (ENG185, 2026-12-28), and every project card a button to it. The
      first of these that a project has:
        its own page     "dashboards"[<project id>], framed at the project's own address like a page
                         from the business folder (merlin-home=1 and look added, the look message
                         with target "*", not inert, no tour), under the key project|<project id>
        a built-in one   the add-on tab that holds it (Marketing, Training) or its built job page
        the default      the project page: one headline, up to four number tiles, a "What needs you"
                         box with one button, then the project's lists
      A project's own address is #project/<name>, a construction project's #<add-on id>/<project id>.
      On the default, a number whose file is missing has no tile, and nothing is estimated.

  14. A project's own page is rebuilt when it is opened (dashboard-rebuild-on-open, 2026-12-29). When
      "dashboard_builds" names the project, the home first sends its "build" address a POST with an
      empty body, and frames the page once the answer {"result"} is in:
        ok           the page is fresh, nothing else shows
        needs_allow  nothing ran: this computer has no yes for that script yet. A bar above the page
                     names the script ("script") and asks. "Refresh automatically" sends the "allow"
                     address, with script=<the name the bar showed>, builds and frames the page again.
                     "Not now" closes the bar; it asks again the next time the page is opened
        failed       the page is the last good one, and one line above it says from when ("page_time")
        no_build     as if there were no such line
      No answer within OWN_WAIT counts as failed. While an answer takes longer than OWN_SLOW a line
      says so. A page left open is built and framed again when the tab comes back into view after
      more than OWN_AWAY, only once the script has its yes. The framed page has no part in any of
      this: it cannot reach the server, and its messages about it are ignored.

  15. One page top and one footer (2026-12-29). The Projects page, an add-on's project list and the
      default dashboard open with the page kit's title row (page-kit.css): the name once, a line of
      small facts, then one status line. Every page of the home's own ends with the kit's footer
      bar. A project card shows the one sentence "line" carries. With from "page" and a date before
      today, the day stands in front of it, because that sentence was written when the page was.
      The card's buttons: Open dashboard, the one main button, then three small picture buttons:
      Claude, Folder (the open_folder action) and Tasks, which opens
      a window with that project's open tasks, priority 1 first, from the data already read.
      A project's own page (key project|<project id>) may show three buttons of its own. It shows
      them only once the home has said which it takes: the look message carries "buttons", the
      words it takes, and is sent again when that frame has loaded. A button there posts
      {type:"moxley-page", v:1, act:"open_claude"|"open_folder"|"tasks"}. The home acts only when
      the message comes from the open frame's window, from a page with no origin of its own, the
      frame key is project|<project id>, the word is one of the three, and the click was inside
      that page. The browser is the witness for the click: the page sends its message with
      includeUserActivation, and the browser, not the page, writes on it whether the page itself
      was just clicked. The home's own flag is no proof, because any click in the home sets it,
      the click that opened the page too. One click is good for one action a second, and for
      Open in Claude and Folder once each. Where a browser does not carry that word, the
      buttons do nothing.
*/
(function () {
  'use strict';

  var H = document.documentElement;
  var SITE = 'https://www.moxleyai.com/';
  var GUIDES = SITE + 'guides';
  /* Both addresses of the site, for the checks: the older one forwards to the newer one. The older one is
     in two parts because the rename script changes it wherever it stands whole. */
  var SITE_HOSTS = ['www.praxisatwork' + '.com', 'www.moxleyai.com'];
  function onSite(u) {
    return typeof u === 'string' && SITE_HOSTS.some(function (h) { return u.indexOf('https://' + h + '/') === 0; });
  }
  /* Where "Report a problem" in the footer bar leads: the support page of the site. */
  var REPORT = SITE + 'contact?ask=support';
  /* The words a project's own page may send (section 15). */
  var PAGE_ACTS = ['open_claude', 'open_folder', 'tasks'];
  /* How often the home acts for a page. A click counts for about five seconds in a browser, so
     within that time the home takes one action a second and does not repeat Open in Claude or
     Folder. Tasks only shows the home's own window, so it may repeat. */
  var PAGE_ACT_GAP = 1000, PAGE_ACT_AGAIN = 5000;
  var pageActed = { at: 0, word: {} };
  /* No update for this many days: the card says so in the warning colour, and the filter finds it. */
  var STALE_DAYS = 14;
  var NO_TASKS = 'No open tasks. To add one, tell Claude: "add a task".';
  var FIRST_ROWS = 3;
  var FIRST_TASKS = 4;
  var FIRST_LINES = 4;
  var TOUR_MS = 5000;
  var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  var DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

  var ICONS = {
    folders: '<path d="M20 5a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h2.5a1.5 1.5 0 0 1 1.2.6l.6.8a1.5 1.5 0 0 0 1.2.6z"/><path d="M3 8.268a2 2 0 0 0-1 1.738V19a2 2 0 0 0 2 2h11a2 2 0 0 0 1.732-1"/>',
    megaphone: '<path d="M3 11v2a1 1 0 0 0 1 1h2l5 4V6L6 10H4a1 1 0 0 0-1 1z"/><path d="M15 9a4 4 0 0 1 0 6"/><path d="M18 6a8 8 0 0 1 0 12"/>',
    'hard-hat': '<path d="M10 10V5a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1v5"/><path d="M14 6a6 6 0 0 1 6 6v3"/><path d="M4 15v-3a6 6 0 0 1 6-6"/><rect x="2" y="15" width="20" height="4" rx="1"/>',
    'graduation-cap': '<path d="M22 10 12 5 2 10l10 5 10-5z"/><path d="M6 12v5c3 2 9 2 12 0v-5"/><path d="M22 10v6"/>',
    lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
    arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    dash: '<rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/>',
    chat: '<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12Z"/>',
    folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"/>',
    tasks: '<path d="m4 7 2 2 3-3M4 16l2 2 3-3M13 8h7M13 17h7"/>',
    phone: '<rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M11 18h2"/>',
    copy: '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    moon: '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>',
    box: '<rect x="3" y="3" width="18" height="18" rx="3"/>',
    building: '<path d="M3 21h18M5 21V9l7-5 7 5v12"/>',
    ext: '<path d="M15 3h6v6M10 14 21 3M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>'
  };

  /* The 11 base skills, their groups and their "Say" lines. */
  var SKILLS = [
    ['Getting set up', [
      ['Set up your profile', 'Teaches Moxley who you are and how you write.', 'set up my profile'],
      ['Set up your company', 'Saves what your business does, its words and its playbooks.', 'set up my company info'],
      ['Start a project', 'Makes a project folder with a brief and a status file.', 'set up a project'],
      ['Turn a folder into a project', 'Adopts a folder you already have, without moving your files.', 'make this folder a project']]],
    ['Every day', [
      ['Keep your task list', 'Adds, closes and reorders tasks, grouped by project.', 'what’s on my plate'],
      ['Draft an email', 'Writes one email in your voice. You press Send.', 'draft an email to Dana about the quote'],
      ['Sound like you', 'Edits a draft so it reads the way you write.', 'edit this so it sounds like me'],
      ['Pull the asks out of a meeting', 'Lists every ask and number from a transcript, each with its quote.', 'dissect this meeting']]],
    ['Housekeeping', [
      ['Save and close', 'Saves decisions and the next step, then closes the chat.', 'save and close'],
      ['Check your setup', 'Checks that Moxley’s files and folders are in place.', 'check my Moxley setup'],
      ['Show the rules', 'Shows the rules Moxley works by.', 'show me Moxley’s rules']]]
  ];

  /* Words for the add-ons the mock-up names, by add-on id. */
  var ADDON_WORDS = {
    construction: {
      blurb: 'Takeoffs, plan markup, bids, budgets, contracts, change orders, schedules, bills and lien waivers, with a dashboard for each construction project.',
      sample: 'This is a sample project. With the plugin on, each of your construction projects gets a dashboard like this.',
      open: 'See your construction projects'
    },
    training: {
      blurb: 'Trains new hires from a text message link: lessons, tests with drawings, daily check-ins and recurring cards like OSHA, with live scores here.',
      sample: 'This is a sample with made-up people and scores. With the plugin on, your own trainees and their scores show here as they come in.',
      on: 'Your dashboard opens here once Claude has set up your training link. The page below is a sample with made-up people.',
      open: 'Open Training'
    },
    marketing: {
      blurb: 'Edits your photos and videos, keeps every photo in one library, makes cards and carousels, cleans up screen recordings, plans and schedules your posts, builds and tracks your ads, and drafts replies to your leads. AI edits run on your own fal.ai account.',
      sample: 'This is a sample with example numbers. The add-on works on your own photos, videos, posts, ads and leads. It does not fill in a page like this one yet.',
      on: 'Say: edit this photo, make a carousel, or plan a campaign. The page below is a sample with example numbers.',
      open: 'Open Marketing'
    }
  };

  /* The sales card over a locked add-on's sample (free-home-first-view, 2026-12-11). The words were
     approved on 2026-12-11 after a builder and a trade contractor review. Every line names
     something the add-on does today; nothing here promises what is coming. An add-on with "audiences" gets a
     switch, one set of lines and one landing page each. A url must pass onSite. */
  var SELL = {
    construction: {
      kicker: 'Moxley for Construction · add-on',
      title: 'An AI assistant for each office job.',
      audiences: [
        { id: 'builder', label: 'Builder', go: 'See Moxley for builders', url: SITE + 'construction/builders',
          lead: 'Each one takes the typing and retyping off your team, so the day goes to the jobs, not the paperwork. Behind this card is a sample job.',
          today: [
            ['Morning briefing', 'Every job, each morning: bills waiting, what is running late, what needs you.'],
            ['Takeoff assistant', 'Counts the windows and doors on the plans.'],
            ['Bid and contract assistant', 'Builds bid packages, compares the bids side by side, drafts your subcontracts.'],
            ['Accounting assistant', 'Files sub invoices from your email and drafts the QuickBooks bill. Nobody types it twice.'],
            ['Scheduling assistant', 'Builds the job schedule, and moves the tasks after it when something runs late.'],
            ['Project manager assistant', 'Writes the daily log from your notes and photos, and drafts follow-ups to subs and suppliers.']] },
        { id: 'trade', label: 'Trade contractor', go: 'See Moxley for trade contractors', url: SITE + 'construction/trades',
          lead: 'Built for trade contractors: from the builder\u2019s plans to getting paid. Each one takes the typing and retyping off your office. Behind this card is a sample job.',
          today: [
            ['Owner\u2019s assistant', 'Drafts your emails to builders and suppliers and keeps your task list.'],
            ['Bid assistant', 'Prices your bid from the builder\u2019s plans.'],
            ['Takeoff assistant', 'Counts the windows and doors on the plans.'],
            ['Buyout assistant', 'Writes one purchase order per supplier from your bid, and tracks each delivery.'],
            ['Contract assistant', 'Reads the builder\u2019s subcontract and flags the risky clauses, with the page.'],
            ['Billing assistant', 'Builds your pay application with retainage, and puts the invoice in QuickBooks.']] }
      ]
    },
    marketing: {
      kicker: 'Moxley for Marketing · add-on',
      title: 'Your marketing team, in one place.',
      lead: 'Turn your job photos into posts, ads and videos, put them out on a schedule, and see what brings in work. Behind this card is a sample business.',
      today: [
        ['Photo editing', 'Fixes the lighting and dresses up your job and architectural photos.'],
        ['Photo to video', 'Turns a still photo into a short video clip.'],
        ['Social posting', 'Schedules your posts on your own accounts.'],
        ['Ads', 'Builds, runs and reads your Facebook and Instagram ads.'],
        ['Campaign plans', 'Plans a campaign: every post, every video and the words for each channel.'],
        ['Lead follow-up', 'Drafts a reply to every lead from your ads, for you to send.']],
      works: 'Works with fal.ai · Blotato · Facebook and Instagram',
      go: 'See Moxley for Marketing', url: SITE + 'marketing'
    },
    training: {
      kicker: 'Moxley Training · add-on',
      title: 'Train new hires from a text message.',
      lead: 'New hires get a link by text: no app, no password. You see their scores here as they come in. Behind this card is a sample with made-up people.',
      today: [
        ['Lessons', 'Short lessons they open on their phone.'],
        ['Tests with drawings', 'Questions with the drawing right in them.'],
        ['Daily check-ins', 'A short check-in each day.'],
        ['Recurring cards', 'Cards like OSHA, and which ones are coming due.'],
        ['Live scores', 'Every trainee\u2019s scores on one page.']]
    }
  };

  var DATA = null;
  var HOME = null;
  var SETTINGS = { menu: 'top', look: 'light' };
  var ACTIONS = {};
  var PAGES = {};
  var DASH = {};
  var BUILDS = {};
  var LINKED = [];
  var state = { kind: 'reg', filt: 'all', frameKey: null, frameSrc: null, frameLive: false, framePage: false, tour: null };

  /* ---------------------------------------------------------------- small helpers */

  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return [].slice.call((r || document).querySelectorAll(s)); }

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  function add(parent) {
    for (var i = 1; i < arguments.length; i++) {
      var c = arguments[i];
      if (c == null || c === false) continue;
      parent.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
    }
    return parent;
  }

  function icon(name, cls) {
    var ns = 'http://www.w3.org/2000/svg';
    var s = document.createElementNS(ns, 'svg');
    s.setAttribute('class', 'i' + (cls ? ' ' + cls : ''));
    s.setAttribute('viewBox', '0 0 24 24');
    s.innerHTML = ICONS[name] || ICONS.box;
    return s;
  }

  function plain(s) {
    if (s == null) return '';
    return String(s)
      .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
      .replace(/(\*\*|__)(.+?)\1/g, '$2')
      .replace(/`([^`]+)`/g, '$1')
      .replace(/^#+\s*/, '')
      .trim();
  }

  function base(p) {
    if (!p) return '';
    var parts = String(p).split(/[\\/]+/).filter(Boolean);
    return parts.length ? parts[parts.length - 1] : String(p);
  }

  function shortPath(p) {
    var parts = String(p || '').split(/[\\/]+/).filter(Boolean);
    return parts.slice(-2).join(' / ');
  }

  function ymd(s) {
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s || '');
    return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null;
  }

  function fmtShort(s) {
    var d = ymd(s);
    return d ? MONTHS[d.getMonth()].slice(0, 3) + ' ' + d.getDate() : '';
  }

  function fmtTime(s) {
    var m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(s || '');
    if (!m) return '';
    var h = +m[4], ap = h < 12 ? 'AM' : 'PM';
    h = h % 12 || 12;
    return MONTHS[+m[2] - 1].slice(0, 3) + ' ' + (+m[3]) + ', ' + h + ':' + m[5] + ' ' + ap;
  }

  function daysSince(s) {
    var d = ymd(s), t = ymd(HOME && HOME.today);
    if (!d || !t) return null;
    return Math.max(0, Math.round((t - d) / 86400000));
  }

  function ago(n) {
    return n === 0 ? 'updated today' : n === 1 ? 'updated yesterday' : 'updated ' + n + ' days ago';
  }

  /* "Open in Claude" carries the project's page id; a click asks the server (open_claude),
     because the browser pane drops a claude:// link the page opens itself. */
  function claudeButton(link, id) {
    link.href = '#';
    link.setAttribute('role', 'button');
    link.dataset.claude = id;
    return link;
  }

  function withParams(address, params) {
    var u = new URL(address, location.href);
    Object.keys(params).forEach(function (k) { u.searchParams.set(k, params[k]); });
    return u.href;
  }

  var toastTimer = null;
  function toast(m) {
    var t = $('#toast');
    t.textContent = m;
    t.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('on'); }, 2600);
  }

  var FAILED = 'That did not work. Ask Claude to open your Moxley home again.';

  function act(name, params) {
    var address = ACTIONS[name];
    if (!address) { toast(FAILED); return Promise.resolve(false); }
    var url;
    try { url = withParams(address, params); } catch (e) { toast(FAILED); return Promise.resolve(false); }
    return fetch(url, { method: 'GET', cache: 'no-store', credentials: 'same-origin' }).then(function (r) {
      if (r.status !== 204) { toast(FAILED); return false; }
      return true;
    }, function () { toast(FAILED); return false; });
  }

  function openAddress(u) {
    if (!onSite(u)) return;
    act('open_url', { url: u });
  }

  function copyLine(txt) {
    var done = function () { toast('Copied: "' + txt + '". Paste it into any Claude chat.'); };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(txt).then(done, function () { fallbackCopy(txt); done(); });
    } else { fallbackCopy(txt); done(); }
  }

  function fallbackCopy(txt) {
    try {
      var a = el('textarea');
      a.value = txt;
      a.setAttribute('readonly', '');
      a.style.position = 'fixed';
      a.style.opacity = '0';
      document.body.appendChild(a);
      a.select();
      document.execCommand('copy');
      a.remove();
    } catch (e) { /* nothing more to try */ }
  }

  function sayRow(line) {
    var row = el('div', 'say');
    var b = el('button', 'cp');
    b.type = 'button';
    b.setAttribute('aria-label', 'Copy');
    b.dataset.copy = line;
    add(b, icon('copy'));
    return add(row, el('i', null, 'Say'), el('q', null, line), b);
  }

  function setSeg(id, v) {
    $$('#' + id + ' button').forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.v === v ? 'true' : 'false'); });
  }

  /* ---------------------------------------------------------------- add-ons */

  function addons() {
    return ((HOME && HOME.addons) || []).map(function (a) {
      var p = PAGES[a.id] || {};
      return {
        id: a.id, name: a.name || a.label || a.id, label: a.label || a.name || a.id, icon: a.icon,
        marker: a.marker, product_page: a.product_page, sample_pages: a.sample_pages,
        numbers: Array.isArray(a.numbers) && a.numbers.length ? a.numbers : null,
        state: p.state || a.state || 'not-activated', url: p.url || null, sample: p.sample || null,
        page: typeof p.page === 'string' && p.page ? p.page : null,
        entry: typeof p.entry === 'string' && /^[0-9a-f]{12}$/.test(p.entry) ? p.entry : null,
        samples: cleanSamples(p.samples, p.sample),
        card: p.card && typeof p.card === 'object' && Array.isArray(p.card.projects) ? p.card : null
      };
    }).filter(function (a) {
      return a.id && (a.state === 'activated' || a.url || a.sample || a.page);
    });
  }

  /* An add-on whose link opens a page from the business folder: it is lit and opens that page live. */
  function lit(a) {
    return a.state === 'activated' || !!a.page;
  }

  /* The dashboard project P opens (section 13): {hash, page} for its own page, {hash, tab: <add-on>}
     for an add-on's tab, {hash} for the default. Never null. */
  function dashboardOf(p) {
    var here = '#project/' + encodeURIComponent(p.name);
    if (DASH[p.id]) return { hash: here, page: DASH[p.id] };
    var tab = tabOf(p);
    return tab ? { hash: '#' + tab.id, tab: tab } : { hash: here };
  }

  /* The add-on whose page lives in this project's folder, else the lit add-on the project's
     `home:` manifest line names (a Marketing project links to the Marketing tab), or null. */
  function tabOf(p) {
    var own = (HOME && HOME.home_pages) || {};
    var mine = (HOME && HOME.own_pages) || {};
    var all = addons();
    for (var i = 0; i < all.length; i++) {
      var o = mine[all[i].id] || own[all[i].id];
      if (all[i].page && o && o.project && p && o.project === p.id) return all[i];
    }
    var tab = p && typeof p.home_tab === 'string' ? p.home_tab : '';
    for (var j = 0; tab && j < all.length; j++) {
      if (all[j].id === tab && lit(all[j])) return all[j];
    }
    return null;
  }

  /* "Open the Marketing tab": the button that names the add-on's tab. */
  function tabLabel(a) {
    return 'Open the ' + (a.label || a.name || a.id) + ' tab';
  }

  function cleanDashboards(d) {
    var out = {};
    Object.keys(d && typeof d === 'object' ? d : {}).forEach(function (id) {
      if (/^[0-9a-f]{12}$/.test(id) && typeof d[id] === 'string' && d[id]) out[id] = d[id];
    });
    return out;
  }

  function cleanBuilds(d) {
    var out = {};
    Object.keys(d && typeof d === 'object' ? d : {}).forEach(function (id) {
      var b = d[id];
      if (DASH[id] && b && typeof b.build === 'string' && b.build && typeof b.allow === 'string' && b.allow) out[id] = b;
    });
    return out;
  }

  /* The add-on's sample businesses: [{id, label, url}]. With no list from the server, its one
     sample as a list of one. */
  function cleanSamples(list, sample) {
    var out = [];
    (Array.isArray(list) ? list : []).forEach(function (s) {
      if (s && typeof s.id === 'string' && s.id && typeof s.url === 'string' && s.url) {
        out.push({ id: s.id, label: typeof s.label === 'string' && s.label ? s.label : s.id, url: s.url });
      }
    });
    if (!out.length && typeof sample === 'string' && sample) out.push({ id: '', label: '', url: sample });
    return out;
  }

  /* An add-on shows a sample when it is not activated, or when it is on with no page and no marker
     file (it has no project folders to list). */
  function showsSample(a) {
    if (a.page) return false;
    return a.state !== 'activated' || (!a.marker && !a.url && !!a.samples.length);
  }

  /* The sample an address names (#<add-on id>/<sample id>), or the first one. */
  function pickSample(a, id) {
    for (var i = 0; i < a.samples.length; i++) if (id && a.samples[i].id === id) return a.samples[i];
    return a.samples[0] || null;
  }

  function addonById(id) {
    var all = addons();
    for (var i = 0; i < all.length; i++) if (all[i].id === id) return all[i];
    return null;
  }

  /* Construction folders leave Projects only when the add-on that owns them is on and has a list page
     or a card. */
  function splitJobs() {
    return addons().some(function (a) { return a.marker === 'job.json' && a.state === 'activated' && (a.url || a.card); });
  }

  /* The activated add-on whose card lists the construction projects, or null. */
  function cardAddon() {
    var all = addons();
    for (var i = 0; i < all.length; i++) {
      if (all[i].marker === 'job.json' && all[i].state === 'activated' && all[i].card) return all[i];
    }
    return null;
  }

  function cardProjects() {
    var a = cardAddon();
    return a ? a.card.projects.filter(function (j) { return j && typeof j.name === 'string' && j.id; }) : [];
  }

  function findCardProject(id) {
    var all = cardProjects();
    for (var i = 0; i < all.length; i++) if (all[i].id === id) return all[i];
    return null;
  }

  /* A builder's folder: construction projects on a card, and no regular ones. It opens on Construction.
     The starter projects setup makes for everyone (p.starter) are not counted, here only: the start-up
     hook's construction_page() makes the same choice, and the two change together. */
  function homeView() {
    var a = cardAddon();
    var regular = regularProjects().filter(function (p) { return !p.starter; });
    return a && cardProjects().length && !regular.length ? a.id : 'projects';
  }

  /* The name a person reads for a project: "Chief of Staff" for the folder ChiefOfStaff. Links, task
     tags and look-ups keep p.name. */
  function shownName(p) {
    return p && typeof p.shown === 'string' && p.shown ? p.shown : p.name;
  }

  /* Where projects are made from: Chief of Staff, or the business folder when it has no such project. */
  function startPlace() {
    var all = (HOME && HOME.projects) || [];
    var chief = all.filter(function (p) { return p.makes_projects && p.exists; })[0];
    if (chief) return el('b', null, shownName(chief));
    return add(el('span', null, 'your business folder, '), el('b', null, base(HOME.business.folder)));
  }

  /* The same, from a project's name alone. */
  function shownFor(name) {
    var all = (HOME && HOME.projects) || [];
    for (var i = 0; i < all.length; i++) if (all[i].name === name) return shownName(all[i]);
    return name;
  }

  /* ---------------------------------------------------------------- projects */

  function regularProjects() {
    var split = splitJobs();
    if (cardAddon()) {
      /* With a card, the folders it lists show on Construction only. A folder holding job.json that
         the card does not list (one the add-on's own scan passes over, or past its cap or its time)
         stays on Projects as a plain project card, so no folder is left off both pages. */
      var onCard = {};
      cardProjects().forEach(function (j) { onCard[j.id] = true; });
      var kept = (HOME.projects || []).filter(function (p) { return !onCard[p.id]; });
      ((HOME.construction_projects || {}).items || []).forEach(function (j) {
        if (!j.in_projects && !onCard[j.id]) kept.push(j);
      });
      return kept;
    }
    var out = (HOME.projects || []).filter(function (p) { return !(split && p.has_job_json); });
    if (!split) {
      ((HOME.construction_projects || {}).items || []).forEach(function (j) {
        if (!j.in_projects) out.push(j);
      });
    }
    return out;
  }

  function findProject(name) {
    var all = regularProjects();
    for (var i = 0; i < all.length; i++) if (all[i].name === name) return all[i];
    return null;
  }

  function updatedDays(p) {
    var u = p.continuity && p.continuity.updated;
    return u && u.date ? daysSince(u.date) : null;
  }

  /* The one sentence on a card (section 15): {day, text}. The day is set only for a sentence a
     project's own page stated on an earlier day than today. */
  function cardLine(p) {
    var l = p && p.line;
    if (!l || typeof l.text !== 'string' || !l.text) return { day: '', text: '' };
    var old = l.from === 'page' && typeof l.date === 'string' && HOME && HOME.today && l.date < HOME.today;
    return { day: old ? fmtShort(l.date) : '', text: plain(l.text) };
  }

  /* When the numbers on the page were read: "today at 3:01 PM", or the day and the time. */
  function readAt() {
    var g = HOME && HOME.generated_at, t = fmtTime(g);
    if (!t) return '';
    return HOME.today && String(g).slice(0, 10) === HOME.today ? 'today at ' + t.split(', ')[1] : t;
  }

  /* One button of a card's row: an icon over a word. SAYS is what a screen reader reads. */
  function menuItem(tag, name, label, says) {
    var b = el(tag);
    if (tag === 'button') b.type = 'button';
    b.title = says;
    b.setAttribute('aria-label', says);
    return add(b, icon(name), el('span', null, label));
  }

  /* The top of a card: two letters, the name, what kind it is, and the number that needs the
     person in a small box (left out when N is not known). */
  function cardTop(name, kind, n, what) {
    var who = el('div');
    who.style.minWidth = '0';
    add(who, el('div', 'nm', name), el('div', 'lab', kind));
    var box = null;
    if (typeof n === 'number') {
      box = el('span', 'p1' + (n ? '' : ' none'), String(n));
      box.title = what;
      box.setAttribute('aria-hidden', 'true');   /* the numbers below say it in words */
    }
    return add(el('div', 'row1'), el('div', 'mono', name.slice(0, 2)), who, box);
  }

  function projectCard(p) {
    var c = el('div', 'card pc click');
    c.tabIndex = 0;
    c.setAttribute('role', 'link');
    c.setAttribute('aria-label', shownName(p));
    c.dataset.go = '#project/' + encodeURIComponent(p.name);
    var t = p.tasks || { open: 0, p1: 0 };
    var p1 = t.p1 || 0;
    add(c, cardTop(shownName(p), 'Project', p1, p1 + (p1 === 1 ? ' priority 1 task' : ' priority 1 tasks')));
    var line = cardLine(p);
    var st = el('p', 'st');
    if (line.day) add(st, el('span', 'day', line.day + ' \u00b7 '));
    add(st, line.text);
    st.title = line.text;
    add(c, st);
    var meta = el('div', 'meta');
    if (p.label === 'design') add(meta, el('span', 'pill', 'Design'));
    add(meta, add(el('span'), el('b', null, String(p1)), ' priority 1'));
    add(meta, add(el('span'), el('b', null, String(t.open || 0)), ' open'));
    var days = updatedDays(p);
    if (days != null) add(meta, el('span', days >= STALE_DAYS ? 'stale' : '', ago(days)));
    add(c, meta);
    var menu = el('div', 'menu');
    var d = menuItem('a', 'dash', 'Open dashboard', 'Open the dashboard');
    d.lastChild.dataset.short = 'Dashboard';   /* the word a narrow card shows */
    d.href = dashboardOf(p).hash;
    add(menu, d);
    if (p.path && p.id) {
      add(menu, claudeButton(menuItem('a', 'chat', 'Claude', 'Open in Claude'), p.id));
      var fo = menuItem('button', 'folder', 'Folder', 'Open the folder');
      fo.dataset.folder = p.id;
      add(menu, fo);
    }
    var tk = menuItem('button', 'tasks', 'Tasks', 'Show the open tasks');
    tk.dataset.tasks = p.name;
    add(menu, tk);
    add(c, menu);
    return c;
  }

  function needsWords(n) {
    return n ? [el('b', null, String(n)), n === 1 ? ' needs you' : ' need you'] : ['Nothing needs you'];
  }

  /* One construction project, in the Projects card style. The card opens its dashboard inside the
     home: the built job page, or the default dashboard until one is built. "Field app" is the construction dashboard server's own button address: a plain link, so
     the server's own checks decide what opens, and a 204 answer leaves the home where it is. */
  function constructionCard(j, conAddon) {
    var go = '#' + conAddon.id + '/' + encodeURIComponent(j.id);
    var c = el('div', 'card pc click');
    c.tabIndex = 0;
    c.setAttribute('role', 'link');
    c.dataset.go = go;
    c.setAttribute('aria-label', j.name);
    var n = typeof j.needs_you === 'number' ? j.needs_you : null;
    add(c, cardTop(j.name, 'Construction', n, n === 1 ? '1 needs you' : n + ' need you'));
    if (j.status) {
      var st = el('p', 'st', plain(j.status));
      st.title = plain(j.status);
      add(c, st);
    }
    var meta = el('div', 'meta');
    if (j.stage) add(meta, el('span', 'pill', j.stage));
    if (n != null) add.apply(null, [add(meta, el('span')).lastChild].concat(needsWords(n)));
    add(c, meta);
    var menu = el('div', 'menu');
    var open = menuItem('a', 'dash', 'Open dashboard', 'Open the dashboard');
    open.lastChild.dataset.short = 'Dashboard';
    open.href = go;
    add(menu, open);
    if (j.path && j.id) {
      add(menu, claudeButton(menuItem('a', 'chat', 'Claude', 'Open in Claude'), j.id));
      var fo = menuItem('button', 'folder', 'Folder', 'Open the folder');
      fo.dataset.folder = j.id;
      add(menu, fo);
    }
    if (j.field_app) {
      var fa = menuItem('a', 'phone', 'Field app', 'Open the field app');
      fa.href = j.field_app;
      add(menu, fa);
    }
    add(c, menu);
    return c;
  }

  function drawProjects() {
    var con = state.kind === 'con';
    var split = splitJobs();
    var conAddon = addonById('construction');
    var q = ($('#q').value || '').toLowerCase();
    var filt = con ? 'all' : state.filt;
    var list = con ? cardProjects() : regularProjects();
    var grid = $('#pgrid');
    grid.textContent = '';
    var shown = 0, withP1 = 0, needs = 0;
    list.forEach(function (p) {
      if (q && p.name.toLowerCase().indexOf(q) < 0 && shownName(p).toLowerCase().indexOf(q) < 0) return;
      if (filt === 'p1' && !(p.tasks && p.tasks.p1)) return;
      if (filt === 'stale') { var d = updatedDays(p); if (d == null || d < STALE_DAYS) return; }
      shown++;
      if (con) {
        needs += typeof p.needs_you === 'number' ? p.needs_you : 0;
        grid.appendChild(constructionCard(p, conAddon || { id: 'construction' }));
        return;
      }
      if (p.tasks && p.tasks.p1) withP1++;
      grid.appendChild(projectCard(p));
    });
    var plainView = !q && filt === 'all';
    var bare = !shown && plainView;
    var empty = $('#pempty');
    empty.hidden = shown > 0;
    empty.textContent = '';
    if (!plainView) empty.textContent = 'No project matches.';
    else if (con) empty.textContent = 'Nothing here yet.';
    else if (split) {
      var link = el('a', null, 'Construction');
      link.href = '#construction';
      add(empty, 'Your construction projects are on the ', link, ' page.');
    } else empty.textContent = 'Nothing here yet.';

    if (plainView) {
      var hero;
      if (con) {
        hero = shown ? shown + (shown === 1 ? ' construction project.' : ' construction projects.')
          + (needs ? ' ' + needs + (needs === 1 ? ' needs you.' : ' need you.') : ' Nothing needs you.')
          : 'No construction projects yet.';
      } else if (shown) hero = shown + (shown === 1 ? ' project.' : ' projects.') + (withP1 ? ' ' + withP1 + (withP1 === 1 ? ' has' : ' have') + ' priority 1 work.' : '');
      else hero = split ? 'No regular projects yet.' : 'No projects yet.';
      $('#heroLine').textContent = hero;
    }
    $('#plead').textContent = con
      ? 'Every project made with ' + (conAddon ? conAddon.name : 'Moxley for Construction') + '. Click a card to open its dashboard.'
      : bare && split ? 'Regular projects show here once you start one.'
        : split ? 'Your regular project folders. Construction projects have their own page. Click a card to see where it stands.'
          : 'Every project folder in your business folder. Click a card to see where it stands.';
    $('#ptitle').textContent = con ? (conAddon && conAddon.label ? conAddon.label : 'Construction') : 'Projects';
    /* the line of help shows only while there is no card to read */
    $('#plead').hidden = shown > 0;
    var ph = con ? 'Find a construction project' : 'Find a project';
    $('#q').placeholder = ph;
    $('#q').setAttribute('aria-label', ph);
    $('#segFilter').style.display = con ? 'none' : '';
    $('#ptools').hidden = bare;

    var np = $('#newproj');
    var withCard = !!cardAddon();
    np.hidden = con && !withCard;
    np.textContent = '';
    if (con && withCard) {
      add(np, el('b', null, 'Start a new construction project.'), ' Open a Claude chat on ', startPlace(),
        ', attach the plans and say the line below. Claude makes the project folder and its dashboard. Nothing is made from this page.', sayRow('start a new construction project'));
    } else if (!con) {
      add(np, el('b', null, 'Start a new project.'), ' Open a Claude chat on ', startPlace(),
        ', and say the line below. Claude makes the project folder. Nothing is made from this page.', sayRow('start a new project'));
    }
  }

  /* ---------------------------------------------------------------- one project */

  function listCard(label, count, src) {
    var c = el('div', 'card');
    var lab = el('div', 'lab', label + (count != null ? ' · ' + count : ''));
    var ul = el('ul', 'list');
    add(c, lab, ul);
    return { card: c, list: ul, src: function (s) { add(c, el('div', 'src', s)); } };
  }

  /* A long task list keeps every priority 1 task, so what it holds is not simply the newest: it passes `mixed`. */
  function fillList(ul, rows, first, total, mixed) {
    rows.forEach(function (r, i) {
      if (i >= first) r.hidden = true;
      ul.appendChild(r);
    });
    if (rows.length > first) {
      var li = el('li');
      var b = el('button', 'tl');
      b.type = 'button';
      var openText = total === rows.length ? 'Show all ' + total
        : mixed ? 'Show ' + rows.length + ' of ' + total : 'Show the ' + rows.length + ' newest';
      b.textContent = openText;
      b.addEventListener('click', function () {
        var open = b.dataset.open !== '1';
        b.dataset.open = open ? '1' : '';
        rows.forEach(function (r, i) { if (i >= first) r.hidden = !open; });
        b.textContent = open ? 'Show less' : openText;
      });
      ul.appendChild(add(li, b));
    }
  }

  function noneRow(text) {
    return el('li', 'none', text);
  }

  function dated(text, date) {
    var li = el('li');
    add(li, el('span', null, text));
    if (date) add(li, el('span', 'r', date));
    return li;
  }

  function fileCard(label, files, folderName, emptyText, withCount) {
    var f = files || { count: 0, newest: [] };
    var k = listCard(label, withCount ? f.count : null);
    if (!f.newest || !f.newest.length) k.list.appendChild(noneRow(emptyText));
    else fillList(k.list, f.newest.map(function (x) { return dated(x.name, fmtShort(x.saved)); }), FIRST_ROWS, f.count);
    k.src('from ' + folderName);
    return k.card;
  }

  /* The full record behind a construction card (its notes, tasks and files), named as the card is. */
  function jobRecord(cp) {
    var all = ((HOME.construction_projects || {}).items || []).concat(HOME.projects || []);
    var rec = all.filter(function (r) { return r.id === cp.id; })[0] || { id: cp.id, name: cp.name, path: cp.path };
    var out = {};
    Object.keys(rec).forEach(function (k) { out[k] = rec[k]; });
    out.shown = cp.name;
    return out;
  }

  /* The headline: one sentence each from the priority 1 count and the last update. */
  function headline(p) {
    var t = p.tasks, days = updatedDays(p), out = [];
    if (t && t.found) out.push(t.p1 ? t.p1 + ' priority 1 task' + (t.p1 === 1 ? '.' : 's.') : 'Nothing at priority 1.');
    if (days != null) out.push(ago(days).replace('u', 'U') + '.');
    return out.join(' ') || 'No notes or tasks yet.';
  }

  /* The number tiles, [label, number, line below]. A number whose file is missing has no tile. */
  function tilesOf(p) {
    var t = p.tasks, days = updatedDays(p), f = p.files && p.files.outputs, out = [];
    if (t && t.found) {
      var oldest = t.first && t.first[0] && t.first[0].date;
      out.push(['Priority 1 tasks', t.p1, !t.p1 ? 'none right now' : oldest ? 'oldest from ' + fmtShort(oldest) : '']);
      out.push(['Open tasks', t.open, (t.added || 'none') + ' added in the last 7 days']);
    }
    if (days != null) {
      out.push(['Last update', days ? days + (days === 1 ? ' day' : ' days') : 'Today',
        (days ? 'since ' : '') + fmtShort(p.continuity.updated.date)]);
    }
    /* past the file cap the count is a floor, so it says so, and a floor of 0 says nothing */
    if (f && f.exists && (f.added || !f.truncated)) {
      out.push(['New files', f.added + (f.truncated ? '+' : ''), 'in the last 7 days']);
    }
    return out;
  }

  /* The top block of the default dashboard (version [A], picked 2026-12-28): the tiles, then what
     needs the person. Returns true when the box holds the next move, so no card repeats it. */
  function drawTop(p, tab) {
    var box = $('#ptop');
    box.textContent = '';
    var tiles = tilesOf(p);
    if (tiles.length) {
      var row = el('div', 'tiles');
      tiles.forEach(function (x) {
        add(row, add(el('div', 'tile'), el('div', 'lab', x[0]), el('div', 'tn', String(x[1])), el('div', 'ts', x[2])));
      });
      add(box, row);
    }
    var t = p.tasks || {}, first = t.first || [];
    var move = !first.length && p.continuity && p.continuity.next_move;
    if (first.length || move) {
      var needs = el('div', 'needs');
      var pill = first.length ? el('span', 'pill act', t.p1 + (t.p1 === 1 ? ' needs you' : ' need you')) : null;
      add(needs, add(el('div', 'nh'), pill, el('h2', null, first.length ? 'What needs you' : 'Next move')));
      if (first.length) {
        var ol = el('ol');
        first.forEach(function (x) {
          var words = plain(x.title || '(no title)');
          var li = el('li', null, words);
          li.title = words;   /* the line is cut to fit; hovering shows the rest */
          add(ol, li);
        });
        add(needs, ol);
        if (t.p1 > first.length) add(needs, el('div', 'src', (t.p1 - first.length) + ' more in Open tasks below'));
      } else {
        add(needs, el('p', 'nm1', plain(move)), el('div', 'src', 'from CONTINUITY.md'));
      }
      var acts = el('div', 'acts');
      if (p.path && p.id) add(acts, claudeButton(el('a', 'nextbtn', 'Open ' + shownName(p) + ' in Claude \u2192'), p.id));
      if (move && tab) add(acts, tabLink(tab, 'btn'));
      if (acts.childNodes.length) add(needs, acts);
      add(box, needs);
    }
    box.hidden = !box.childNodes.length;
    return !!move;
  }

  function tabLink(tab, cls) {
    var a = el('a', cls, tabLabel(tab) + ' \u2192');
    a.href = '#' + tab.id;
    a.dataset.tab = tab.id;
    return a;
  }

  /* A project's open tasks in reading order: priority 1 first, tasks with no priority last; within
     a priority the list's own order stays. */
  function taskRank(x) { return { P1: 1, P2: 2, P3: 3 }[x.priority] || 4; }

  function taskLines(t) {
    return ((t && t.lines) || []).map(function (x, i) { return [x, i]; })
      .sort(function (a, b) { return taskRank(a[0]) - taskRank(b[0]) || a[1] - b[1]; })
      .map(function (p) { return p[0]; });
  }

  /* One task row: the priority and what the task is, nothing more. */
  function taskRow(x) {
    var li = el('li', 'task');
    if (taskRank(x) < 4) add(li, el('span', 'pill' + (x.priority === 'P1' ? ' act' : ''), 'Priority ' + x.priority.slice(1)));
    add(li, el('span', 'tt', plain(x.title || '(no title)')));
    return li;
  }

  function taskFile(lines) {
    return lines.length && lines[0].list ? base(lines[0].list) : (HOME.tasks && HOME.tasks.lists && HOME.tasks.lists[0] ? base(HOME.tasks.lists[0]) : 'TASKS.md');
  }

  /* The footer bar every page of the home's own ends with (section 15): the logo, where the
     numbers were read and when, then Guides and Report a problem. */
  function drawFoot(node, read) {
    if (!node) return;
    node.textContent = '';
    var logo = el('span', 'pk-logo');
    logo.setAttribute('role', 'img');
    logo.setAttribute('aria-label', 'Moxley');
    var g = el('a', null, 'Guides');
    g.href = GUIDES;
    g.dataset.guides = '1';
    var r = el('button', null, 'Report a problem');
    r.type = 'button';
    r.dataset.report = '1';
    add(node, logo, el('span', 'pk-foot-read', read), g, r);
  }

  /* The open tasks window (section 15): one project's open tasks over the page, from the data the
     home already holds. It opens from a card's Tasks button, from the default dashboard's, and
     from a project's own page. */
  var tw = { box: null, opener: null };

  function twOpen(p) {
    twClose();
    tw.opener = document.activeElement;
    var t = p.tasks || { open: 0, lines: [] };
    var lines = taskLines(t);
    var n = t.open || 0;
    var box = el('div', 'tw');
    var scrim = el('div', 'tw-scrim');
    scrim.dataset.twclose = '1';
    var win = el('div', 'tw-win');
    win.setAttribute('role', 'dialog');
    win.setAttribute('aria-modal', 'true');
    win.setAttribute('aria-label', shownName(p) + ', open tasks');
    var x = el('button', 'ghost', 'Close');
    x.type = 'button';
    x.dataset.twclose = '1';
    add(win, add(el('div', 'tw-top'), el('h2', null, shownName(p) + ' \u00b7 ' + n + (n === 1 ? ' open task' : ' open tasks')), el('span', 'sp'), x));
    var ul = el('ul', 'list');
    if (!lines.length) ul.appendChild(noneRow(NO_TASKS));
    else lines.forEach(function (l) { ul.appendChild(taskRow(l)); });
    var body = add(el('div', 'tw-body'), ul);
    if (n > lines.length && lines.length) add(body, el('div', 'src', 'Showing ' + lines.length + ' of ' + n + '. Every priority 1 task is shown.'));
    add(win, body);
    var foot = add(el('div', 'tw-foot'), el('div', 'src', 'from ' + taskFile(lines)));
    if (p.path && p.id) add(foot, claudeButton(el('a', 'btn', 'Open in Claude'), p.id));
    add(win, foot);
    add(box, scrim, win);
    document.body.appendChild(box);
    tw.box = box;
    if (x.focus) x.focus();
  }

  function twClose() {
    var box = tw.box;
    if (!box) return false;
    tw.box = null;
    box.remove();
    if (tw.opener && tw.opener.focus) tw.opener.focus();
    tw.opener = null;
    return true;
  }

  /* A project or construction item by its page id, or null. */
  function projectById(id) {
    var all = ((HOME && HOME.projects) || []).concat((HOME && HOME.construction_projects && HOME.construction_projects.items) || []);
    for (var i = 0; i < all.length; i++) if (all[i].id === id) return all[i];
    return null;
  }

  /* A button on a project's own page (section 15). onFrameMessage has checked where the message
     came from; this checks its shape, that the word is one of the three, and that the person has
     just clicked. */
  function pageAct(id, d, clicked) {
    if (!d || typeof d !== 'object' || d.type !== 'moxley-page' || d.v !== 1) return;
    if (typeof d.act !== 'string' || PAGE_ACTS.indexOf(d.act) < 0 || !/^[0-9a-f]{12}$/.test(id)) return;
    /* CLICKED is what the browser wrote on the message about the page itself. Without it, or with
       "not clicked", nothing happens, whatever the home's own flag says. */
    if (!clicked || clicked.isActive !== true || !personActed()) return;
    var now = Date.now(), again = id + '|' + d.act;
    if (now - pageActed.at < PAGE_ACT_GAP) return;
    if (d.act !== 'tasks' && now - (pageActed.word[again] || 0) < PAGE_ACT_AGAIN) return;
    pageActed.at = now;
    pageActed.word[again] = now;
    if (d.act === 'tasks') {
      var p = projectById(id);
      if (p) twOpen(p);
      return;
    }
    act(d.act, { id: id });
  }

  /* The default dashboard. JOB is the construction card it belongs to, or nothing. */
  function drawProject(p, job) {
    state.shown = p;
    $('#pkind').textContent = job ? 'Construction' + (job.stage ? ' \u00b7 ' + job.stage : '') : 'Project';
    $('#pname').textContent = shownName(p);
    var seen = updatedDays(p);
    $('#pfacts').textContent = (seen != null ? ' \u00b7 ' + ago(seen) : '') + ' \u00b7 numbers read ' + readAt();
    /* the status line says what the project's card says, so the two never disagree */
    $('#phero').textContent = cardLine(p).text || headline(p);
    var c = p.continuity;
    var tab = job ? null : tabOf(p);
    var moved = drawTop(p, tab);
    /* the title row holds the buttons: Open in Claude, Folder, Tasks */
    var cl = $('#pclaude');
    if (p.path && p.id) { claudeButton(cl, p.id); cl.hidden = false; } else { cl.removeAttribute('href'); delete cl.dataset.claude; cl.hidden = true; }
    var fo = $('#pfolder');
    fo.dataset.id = p.id || '';
    fo.hidden = !p.id;
    drawFoot($('#jfoot'), 'Read from the ' + shownName(p) + ' folder \u00b7 ' + fmtTime(HOME.generated_at));

    var cards = $('#pcards');
    cards.textContent = '';

    /* What the project is for, from its brief.md (2026-12-09). */
    var b = p.brief;
    if (b && (b.purpose || b.does || b.not_for || b.rule)) {
      var ov = el('div', 'card ov');
      add(ov, el('div', 'lab', 'What this project is for'));
      if (b.purpose) add(ov, el('p', 'ovp', plain(b.purpose)));
      var dl = el('dl', 'ovl');
      [['Use it for', b.does], ['Not for', b.not_for], ['Rule', b.rule]].forEach(function (r) {
        if (r[1]) add(dl, el('dt', null, r[0]), el('dd', null, plain(r[1])));
      });
      if (dl.children.length) add(ov, dl);
      add(ov, el('div', 'src', 'from brief.md'));
      cards.appendChild(ov);
    }

    if (!moved) {
      var nx = el('div', 'card nx');
      add(nx, el('div', 'lab', 'Next move'));
      if (c && c.next_move) add(nx, el('p', null, plain(c.next_move))).lastChild.style.margin = '0';
      else add(nx, el('p', 'saved none', 'No next move yet. It shows up here once Moxley saves your work.'));
      if (tab) add(nx, tabLink(tab, 'nextbtn'));
      var days = updatedDays(p);
      add(nx, el('div', 'src', 'from CONTINUITY.md' + (days != null ? ' · ' + ago(days) + ' (' + fmtShort(c.updated.date) + ')' : '')));
      cards.appendChild(nx);
    }

    /* A new project: one Getting started list in place of five empty boxes. Each box comes
       back as soon as anything is saved in it. */
    var fl = p.files || {};
    var t = p.tasks || { open: 0, lines: [] };
    var ds = (c && c.decisions) || [];
    var none = function (f) { return !f || !f.count; };
    if (p.exists !== false && !ds.length && !t.open && none(fl.outputs) && none(fl.meetings) && none(fl.updates)) {
      var gs = el('div', 'card gs');
      add(gs, el('div', 'lab', 'Getting started · tell Claude'));
      var ol = el('ol', 'gsl');
      [['add a task', 'puts a task on this project'],
       ['dissect this meeting', 'after a call, lists every ask'], ['save this to the project', 'keeps a finished file here']]
        .forEach(function (r) {
          var li = el('li');
          add(li, el('b', null, '"' + r[0] + '"'), document.createTextNode(' '), el('span', null, r[1]));
          ol.appendChild(li);
        });
      add(gs, ol, el('div', 'src', 'shows until anything is saved in this project'));
      cards.appendChild(gs);
      return;
    }

    var dec = listCard('Recent decisions');
    if (!ds.length) dec.list.appendChild(noneRow('No decisions yet. They show up here as Moxley saves them.'));
    else ds.forEach(function (d) { dec.list.appendChild(dated(plain(d))); });
    dec.src('from CONTINUITY.md');
    cards.appendChild(dec.card);

    var tk = listCard('Open tasks', t.open);
    /* Each row is the priority and what the task is, nothing more. Priority 1 first, tasks
       with no priority last; within a priority the list's own order stays. */
    var lines = taskLines(t);
    if (!lines.length) tk.list.appendChild(noneRow(NO_TASKS));
    else fillList(tk.list, lines.map(taskRow), FIRST_TASKS, t.open, true);
    tk.src('from ' + taskFile(lines));
    cards.appendChild(tk.card);

    cards.appendChild(fileCard('Latest files', fl.outputs, 'outputs/', 'No files saved yet. To add one, tell Claude: "save this to the project".', true));
    cards.appendChild(fileCard('Meetings', fl.meetings, 'knowledge/meetings/', 'No meetings saved yet. To add one, tell Claude: "dissect this meeting".', true));
    cards.appendChild(fileCard('Session log', fl.updates, 'updates/', 'Nothing here yet. Moxley adds a note each time it saves your work.', false));
  }

  /* ---------------------------------------------------------------- settings */

  function firstLines(text) {
    var out = [];
    String(text || '').split('\n').forEach(function (l) {
      if (out.length < FIRST_LINES && l.trim()) out.push(l.replace(/\s+$/, ''));
    });
    return out.join('\n');
  }

  /* Saved text as the person wrote it, minus the marks that only mean layout: a heading line
     loses its leading # signs and shows bold, and ** pairs around a word are dropped. */
  function savedBlock(cls, text) {
    var p = el('p', cls);
    String(text).split('\n').forEach(function (l, i) {
      if (i) p.appendChild(document.createTextNode('\n'));
      var h = /^#{1,6}\s+(.*)$/.exec(l);
      var t = (h ? h[1] : l).replace(/\*\*(.+?)\*\*/g, '$1');
      if (h) add(p, el('b', null, t)); else p.appendChild(document.createTextNode(t));
    });
    return p;
  }

  function savedCard(title, files, sayLine, src, extra) {
    var c = el('div', 'card');
    add(c, el('h2', null, title));
    var texts = files.filter(function (f) { return f && f.text != null && String(f.text).trim(); });
    if (!texts.length) {
      add(c, el('p', 'saved none', 'Nothing saved yet.'));
    } else {
      var first = firstLines(texts[0].text);
      add(c, savedBlock('saved first', first));
      if (extra) add(c, el('p', 'saved', extra)).lastChild.style.color = 'var(--app-muted)';
      var more = el('div', 'more');
      texts.forEach(function (f) {
        if (f.label) add(more, el('div', 'lab', f.label));
        add(more, savedBlock('saved', String(f.text).replace(/\s+$/, '')));
      });
      add(c, more);
      var b = el('button', 'tl', 'Show all');
      b.type = 'button';
      b.dataset.more = '1';
      add(c, b);
    }
    add(c, sayRow(sayLine));
    (Array.isArray(src) ? src : [src]).forEach(function (s) { if (s) add(c, el('div', 'src', s)); });
    return c;
  }

  function fileSrc(f, fallback) {
    return f ? f.file + (f.saved ? ' · updated ' + fmtShort(f.saved) : '') : fallback;
  }

  function drawSettings() {
    var am = HOME.about_me || {};
    var box = $('#aboutCards');
    box.textContent = '';
    box.appendChild(savedCard('About me', [am.about_me], 'update my about-me', fileSrc(am.about_me, 'about-me.md')));

    var bz = HOME.businesses || { count: 0, items: [] };
    var bfiles = [];
    (bz.items || []).forEach(function (b) {
      (b.files || []).forEach(function (f, i) {
        bfiles.push({ text: f.text, label: (bz.items.length > 1 || b.files.length > 1) ? b.name + ' · ' + f.file : (i === 0 ? null : f.file) });
      });
    });
    var bsrc = 'memory/businesses/' + (bz.count ? ' · ' + bz.count + (bz.count === 1 ? ' business' : ' businesses') : '') + (bz.saved ? ' · updated ' + fmtShort(bz.saved) : '');
    box.appendChild(savedCard('My company', bfiles, 'update my company info', bsrc));

    var v = am.voice;
    var samples = v && v.samples ? v.samples + (v.samples === 1 ? ' piece of your own writing saved' : ' pieces of your own writing saved') : null;
    box.appendChild(savedCard('My writing style', [v], 'add a writing sample', fileSrc(v, 'voice.md'), samples));

    var sg = am.email_signature, tp = am.email_template;
    var srcs = [fileSrc(sg, 'email-signature.md')];
    if (tp && !tp.is_starter) srcs.push(fileSrc(tp));
    box.appendChild(savedCard('Email sign-off', [sg], 'change my email signature', srcs));

    var sk = $('#skills');
    sk.textContent = '';
    SKILLS.forEach(function (g) {
      var grid = el('div', 'grid');
      g[1].forEach(function (s) {
        grid.appendChild(add(el('div', 'card sk'), el('h3', null, s[0]), el('p', null, s[1]), sayRow(s[2])));
      });
      sk.appendChild(add(el('div', 'grp'), el('div', 'lab', g[0]), grid));
    });

    var pc = $('#pluginCards');
    pc.textContent = '';
    var mv = HOME.plugins && HOME.plugins['merlin'];
    var head = add(el('div', 'cardhead'), el('h2', null, 'Moxley'));
    if (mv && mv.numbers) add(head, el('span', 'pill', 'Version ' + mv.numbers.join('.')));
    pc.appendChild(add(el('div', 'card'), head, el('p', 'lead', 'The base. Projects, tasks, your profile, email drafts, meetings.')));
    var list = addons();
    list.forEach(function (a) {
      var words = ADDON_WORDS[a.id] || {};
      var on = a.state === 'activated';
      var pill = on ? el('span', 'pill', 'Activated' + (a.numbers ? ' · ' + a.numbers.join('.') : ''))
        : el('span', 'pill off', a.state === 'bought-not-installed' ? 'Not installed' : 'Not activated');
      var card = add(el('div', 'card'), add(el('div', 'cardhead'), el('h2', null, a.name), pill));
      if (words.blurb) add(card, el('p', 'lead', words.blurb));
      var link = el('a', 'tl', lit(a) ? (words.open || 'Open ' + a.label) : 'See a sample');
      link.href = '#' + a.id;
      add(card, link);
      pc.appendChild(card);
    });
    if (list.length) {
      var g = el('a', 'tl', 'Open the guides');
      g.href = GUIDES;
      g.dataset.guides = '1';
      pc.appendChild(add(el('div', 'card'), el('h2', null, 'Add-ons'), el('p', 'lead', 'Each add-on has a sample in the menu. The guides say what each one does.'), g));
    }

    var kv = $('#installKv');
    kv.textContent = '';
    var b = HOME.business || {};
    var rows = [['Business folder', shortPath(b.folder), b.folder]];
    if (b.hq) rows.push(['Moxley’s own files', b.hq === b.folder ? shortPath(b.hq) : shortPath(b.folder) + ' / ' + base(b.hq), b.hq]);
    rows.push(['Projects', String(regularProjects().length)]);
    rows.forEach(function (r) {
      var dd = el('dd', null, r[1]);
      if (r[2]) dd.title = r[2];
      add(kv, el('dt', null, r[0]), dd);
    });
    var vers = ((HOME.plugins && HOME.plugins.installed) || []).filter(function (p) {
      return p && p.name && Array.isArray(p.numbers) && p.numbers.length;
    });
    if (vers.length) {
      var vd = el('dd');
      vers.forEach(function (p) {
        add(vd, el('div', null, p.name.split('@')[0] + ' ' + p.numbers.join('.') + (p.enabled === false ? ' (switched off)' : '')));
      });
      add(kv, el('dt', null, 'Versions'), vd);
    }
    var help = el('a', 'tl', 'Guides');
    help.href = GUIDES;
    help.dataset.guides = '1';
    add(kv, el('dt', null, 'Help'), add(el('dd'), help));

    var from = b.hq ? (b.layout === 'hq' ? base(b.hq) + '/context' : base(b.hq)) + ' and the installed plugins' : 'the installed plugins';
    drawFoot($('#sfoot'), 'Read from ' + from + ' \u00b7 ' + fmtTime(HOME.generated_at));
  }

  /* ---------------------------------------------------------------- menu */

  function drawMenu() {
    $$('.addon-links').forEach(function (box) {
      box.textContent = '';
      var side = box.dataset.place === 'side';
      addons().forEach(function (a) {
        var off = !lit(a);
        var link = el('a', 'nl' + (off ? ' off' : ''));
        link.href = '#' + a.id;
        link.dataset.nav = a.id;
        link.setAttribute('aria-label', a.label + (off ? ', add-on, not activated' : ''));
        add(link, icon(a.icon), el('span', null, a.label));
        if (side) {
          link.dataset.tip = off ? a.label + ' · add-on, not activated' : a.label;
          add(link, el('em', 'tag', off ? 'Add-on' : 'Plugin'));
        } else if (off) {
          add(link, icon('lock', 'lk'));
        }
        box.appendChild(link);
      });
    });
  }

  /* ---------------------------------------------------------------- shared with you */

  function cleanLinked(list) {
    var hex = /^[0-9a-f]{12}$/;
    return (Array.isArray(list) ? list : []).filter(function (e) {
      return e && typeof e.id === 'string' && hex.test(e.id) && typeof e.name === 'string' && e.name;
    }).map(function (e) {
      return {
        id: e.id, name: e.name, via: typeof e.via === 'string' && e.via ? e.via : null,
        project: typeof e.project === 'string' && e.project && e.project.length <= 120 ? e.project : null,
        modules: (Array.isArray(e.modules) ? e.modules : []).filter(function (m) {
          return m && typeof m.id === 'string' && typeof m.url === 'string' && m.url.indexOf('/h/') === 0;
        }).map(function (m) {
          var out = { id: m.id, url: m.url };
          if (typeof m.label === 'string' && m.label && m.label.length <= 40) out.label = m.label;
          return out;
        }),
        field_app: (Array.isArray(e.field_app) ? e.field_app : []).filter(function (f) {
          return f && typeof f.name === 'string' && f.name && /^[0-9]{1,2}$/.test(String(f.n));
        })
      };
    }).filter(function (e) { return e.modules.length || e.field_app.length; });
  }

  function moduleLabel(id) {
    var a = ((HOME && HOME.addons) || []).filter(function (x) { return x && x.id === id; })[0];
    return a && a.label ? a.label : id;
  }

  function moduleIcon(id) {
    var a = ((HOME && HOME.addons) || []).filter(function (x) { return x && x.id === id; })[0];
    return a && a.icon ? a.icon : 'box';
  }

  function findShared(eid, mid) {
    var e = LINKED.filter(function (x) { return x.id === eid; })[0];
    var m = e ? e.modules.filter(function (x) { return x.id === mid; })[0] : null;
    return m ? { entry: e, module: m } : null;
  }

  function sharedLabel(m) {
    return m.label || moduleLabel(m.id);
  }

  function sharedIcon(m) {
    return m.label ? 'folders' : moduleIcon(m.id);
  }

  function sharedRows(box, side) {
    LINKED.forEach(function (e) {
      var co = el('div', 'cl-co');
      co.title = e.name;
      add(co, el('span', 'mono', e.name.charAt(0).toUpperCase()), el('span', 'nm', e.name));
      box.appendChild(co);
      e.modules.forEach(function (m) {
        var label = sharedLabel(m);
        var link = el('a', 'nl sub');
        link.href = '#shared/' + e.id + '/' + encodeURIComponent(m.id);
        link.dataset[side ? 'nav' : 'shnav'] = 'shared/' + e.id + '/' + m.id;
        link.dataset.tip = e.name + ' · ' + label;
        if (!side) link.setAttribute('role', 'menuitem');
        add(link, icon(sharedIcon(m)), el('span', null, label));
        box.appendChild(link);
      });
      e.field_app.forEach(function (f) {
        var link = el('a', 'nl sub');
        link.href = '#';
        link.setAttribute('role', side ? 'button' : 'menuitem');
        link.dataset.fieldapp = e.id;
        link.dataset.n = String(f.n);
        link.dataset.tip = f.name + ' (opens the field app)';
        link.setAttribute('aria-label', f.name + ', opens the field app in your browser');
        add(link, icon('building'), el('span', null, f.name), icon('ext', 'ext'));
        box.appendChild(link);
      });
    });
  }

  function drawShared() {
    var on = LINKED.length > 0;
    $$('.shared-links').forEach(function (box) {
      box.textContent = '';
      if (!on) return;
      add(box, el('hr'), el('div', 'cl-h', 'Shared with you'));
      sharedRows(box, true);
    });
    var top = $('#sharedTop'), pop = $('#sharedPop'), bar = $('.topbar');
    if (top) top.hidden = !on;
    if (bar) bar.classList.toggle('with-shared', on);
    fitBar();
    if (pop) {
      pop.textContent = '';
      if (on) { add(pop, el('div', 'cl-h', 'Shared with you')); sharedRows(pop, false); }
    }
    closePop();
  }

  function closePop() {
    var pop = $('#sharedPop'), b = $('#sharedBtn');
    if (pop) pop.hidden = true;
    if (b) b.setAttribute('aria-expanded', 'false');
  }

  function togglePop() {
    var pop = $('#sharedPop'), b = $('#sharedBtn');
    if (!pop || !b) return;
    var open = pop.hidden;
    pop.hidden = !open;
    b.setAttribute('aria-expanded', open ? 'true' : 'false');
  }

  var SHARED_LINE = 'Read from a folder shared with you, on this computer. If it is unshared, it leaves this menu.';

  function drawSharedBar(found) {
    var bar = $('#shbar');
    if (!bar) return;
    bar.hidden = !found;
    if (!found) return;
    $('#shT').textContent = found.entry.name + ' · ' + sharedLabel(found.module);
    $('#shChip').textContent = found.entry.via ? 'Shared through ' + found.entry.via : 'Shared with you';
    $('#shS').textContent = SHARED_LINE;
  }

  /* ---------------------------------------------------------------- plugin frame */

  function stopTour() {
    if (state.tour) clearInterval(state.tour);
    state.tour = null;
  }

  function startTour(src, pages) {
    stopTour();
    if (!pages || pages.length < 2) return;
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    var i = 0;
    var root = src.split('#')[0];
    state.tour = setInterval(function () {
      var f = $('#framewrap iframe');
      if (!f) { stopTour(); return; }
      i = (i + 1) % pages.length;
      try { f.contentWindow.location.replace(root + '#' + encodeURIComponent(pages[i])); } catch (e) { stopTour(); }
    }, TOUR_MS);
  }

  function closeFrame() {
    if (pv.open) pvClose(true);
    pv.cards = [];
    pv.stages = [];
    pv.src = null;
    stopTour();
    media.waiting = [];
    media.saves = 0;
    leaveFullscreen();
    ownStop();
    var f = $('#framewrap iframe');
    if (f) f.remove();
    state.frameKey = null;
    state.frameSrc = null;
    state.frameLive = false;
    state.framePage = false;
  }

  function openFrame(key, a, pre, sample, own) {
    closeFrame();  /* a new frame every time a plugin page opens; one is never reused */
    var address = own ? a.page : pre ? (sample ? sample.url : a.sample) : a.url;
    if (!address) return;
    var src;
    try { src = withParams(address, { 'merlin-home': '1', look: SETTINGS.look }); } catch (e) { return; }
    var f = document.createElement('iframe');
    f.title = a.name;
    if (pre) {
      f.setAttribute('inert', '');
      f.tabIndex = -1;
    }
    /* A page from the business folder is locked down by the header the server sends with it.
       The frame itself gets no sandbox attribute: the Claude app's browser pane refuses to load
       a frame that has one (measured 2026-11-30), and the page would stay blank. */
    /* No allow attribute: a page that asks for full screen asks the home (section 11), so a
       page that moved its frame to another website never gets full screen of its own. */
    f.src = src;
    $('#framewrap').appendChild(f);
    state.frameKey = key;
    state.frameSrc = src;
    state.frameLive = !pre;
    state.framePage = !!own;
    if (pre) startTour(src, a.sample_pages);
  }

  /* Photos for a shared page (section 9 at the top). */
  var MEDIA_RUN = 6, MEDIA_WAIT = 400;
  var MEDIA_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'video/mp4'];
  var media = { running: 0, video: 0, waiting: [], saving: false, saves: 0 };
  var MEDIA_TIMEOUT = 60000, VIDEO_TIMEOUT = 180000, SAVE_MAX = 20;

  /* A fetch that gives up, reading included: a file that never arrives (a Drive file still
     downloading) must not hold its lane for good. READ(response) returns the body, or null. */
  function fetchFor(url, ms, read) {
    var ctl = typeof AbortController === 'function' ? new AbortController() : null;
    var timer;
    var gaveUp = new Promise(function (resolve, reject) {
      timer = setTimeout(function () { if (ctl) ctl.abort(); reject(new Error('timeout')); }, ms);
    });
    var opts = { cache: 'no-store', credentials: 'same-origin', redirect: 'error' };
    if (ctl) opts.signal = ctl.signal;
    return Promise.race([fetch(url, opts).then(read), gaveUp]).then(function (body) { clearTimeout(timer); return body; },
      function (e) { clearTimeout(timer); throw e; });
  }

  /* True while the person has just clicked or pressed a key: a click inside the frame counts for
     the home too. Without the API, nothing that needs it runs. */
  function personActed() {
    var u = typeof navigator !== 'undefined' ? navigator.userActivation : null;
    return !!(u && u.isActive);
  }

  function isVideo(path) {
    return /\.mp4$/i.test(path);
  }

  function mediaAddress(eid, path) {
    if (typeof path !== 'string' || !path || path.length > 1024) return null;
    var parts = path.split('/');
    for (var i = 0; i < parts.length; i++) {
      var p = parts[i];
      if (!p || p === '.' || p === '..' || /[\\\u0000-\u001f\u007f]/.test(p)) return null;
    }
    var base = location.pathname.replace(/[^/]*$/, '') + 'linked/' + eid + '/media/';
    var u;
    try { u = new URL(base + parts.map(encodeURIComponent).join('/'), location.href); } catch (e) { return null; }
    if (u.origin !== location.origin || u.pathname.indexOf(base) !== 0 || u.search || u.hash) return null;
    return u.href;
  }

  /* The frame still shows the page that asked: the main frame, or a page draft in the popover. */
  function frameLive(f, key) {
    if ($('#framewrap iframe') === f && state.frameKey === key) return true;
    return !!(dr.pageKey && dr.pageKey === key && dr.box && !dr.box.hidden && dr.box.querySelector('iframe.dwpage') === f);
  }

  function mediaAnswer(f, frameKey, id, answer) {
    if (!frameLive(f, frameKey) || !f.contentWindow) return;
    var msg = { type: 'merlin-media', v: 1, id: id, ok: !!answer };
    if (answer) { msg.contentType = answer.type; msg.bytes = answer.bytes; }
    try { f.contentWindow.postMessage(msg, '*', answer ? [answer.bytes] : []); } catch (e) { /* frame gone */ }
  }

  function mediaNext() {
    while (media.running < MEDIA_RUN && media.waiting.length) {
      var at = -1;
      for (var i = 0; i < media.waiting.length; i++) {
        if (!media.waiting[i].video || !media.video) { at = i; break; }  /* one video at a time */
      }
      if (at < 0) return;
      var job = media.waiting.splice(at, 1)[0];
      if (!frameLive(job.f, job.key)) continue;  /* left that page */
      media.running++;
      if (job.video) media.video++;
      (function (job) {
        var type = null;
        fetchFor(job.url, job.video ? VIDEO_TIMEOUT : MEDIA_TIMEOUT, function (r) {
          type = ((r.headers && r.headers.get('Content-Type')) || '').split(';')[0].trim().toLowerCase();
          if (!r.ok || r.status !== 200 || MEDIA_TYPES.indexOf(type) < 0) return null;
          if ((type === 'video/mp4') !== job.video) return null;
          return r.arrayBuffer();
        }).then(function (bytes) {
          mediaAnswer(job.f, job.key, job.id, bytes ? { type: type, bytes: bytes } : null);
        }, function () {
          mediaAnswer(job.f, job.key, job.id, null);
        }).then(function () {
          media.running--;
          if (job.video) media.video--;
          mediaNext();
        });
      })(job);
    }
  }

  function mediaRequest(f, eid, d, fkey) {
    var id = d.id, key = fkey || state.frameKey;
    if (!((typeof id === 'number' && isFinite(id)) || (typeof id === 'string' && id.length <= 64))) return;
    var url = mediaAddress(eid, d.path);
    if (!url) return mediaAnswer(f, key, id, null);
    if (media.waiting.length >= MEDIA_WAIT) return mediaAnswer(f, key, id, null);
    media.waiting.push({ f: f, key: key, id: id, url: url, video: isVideo(d.path) });
    mediaNext();
  }

  /* A page asks the home to save one of its files (section 10 at the top). */
  function saveName(path) {
    /* the file's own name: no folder, no control or direction character, nothing Windows or
       macOS refuses in a name, no leading or trailing dot or space, at most 120 characters */
    var name = String(path).split('/').pop();
    if (name.normalize) name = name.normalize('NFC');
    name = name.replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069\\/:*?"<>|]/g, '')
      .replace(/^[\s.]+|[\s.]+$/g, '');
    if (name.length > 120) name = name.slice(-120).replace(/^[\s.]+/, '');
    return name || 'download';
  }

  function downloadAnswer(f, frameKey, id, ok) {
    if ($('#framewrap iframe') !== f || state.frameKey !== frameKey || !f.contentWindow) return;
    try { f.contentWindow.postMessage({ type: 'merlin-download', v: 1, id: id, ok: !!ok }, '*'); } catch (e) { /* frame gone */ }
  }

  function downloadRequest(f, eid, d) {
    var id = d.id, key = state.frameKey;
    if (!((typeof id === 'number' && isFinite(id)) || (typeof id === 'string' && id.length <= 64))) return;
    var url = mediaAddress(eid, d.path);
    /* only right after a click, one at a time, at most SAVE_MAX for one page */
    if (!url || media.saving || media.saves >= SAVE_MAX || !personActed()) return downloadAnswer(f, key, id, false);
    media.saving = true;
    media.saves++;
    var type = null;
    fetchFor(url, VIDEO_TIMEOUT, function (r) {
      type = ((r.headers && r.headers.get('Content-Type')) || '').split(';')[0].trim().toLowerCase();
      if (!r.ok || r.status !== 200 || MEDIA_TYPES.indexOf(type) < 0) return null;
      if ((type === 'video/mp4') !== isVideo(d.path)) return null;
      return r.blob();
    }).then(function (blob) {
      /* saved only while that same page is still the one shown */
      if (!blob || $('#framewrap iframe') !== f || state.frameKey !== key) return false;
      var u = URL.createObjectURL(new Blob([blob], { type: type }));
      var a = document.createElement('a');
      a.href = u;
      a.download = saveName(d.path);
      a.rel = 'noopener';
      a.hidden = true;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(function () { URL.revokeObjectURL(u); }, 60000);
      return true;
    }).then(function (ok) {
      downloadAnswer(f, key, id, ok);
    }, function () {
      downloadAnswer(f, key, id, false);
    }).then(function () { media.saving = false; });
  }

  /* A page asks for full screen (section 11 at the top): the home shows its own frame box full
     screen, with its own way out, and tells the page when that changes. */
  function fsBox() { return $('#framewrap'); }

  function fullscreenNow() {
    return !!(document.fullscreenElement && document.fullscreenElement === fsBox());
  }

  function leaveFullscreen() {
    if (fullscreenNow() && document.exitFullscreen) {
      try { document.exitFullscreen().catch(function () {}); } catch (e) { /* already out */ }
    }
  }

  function tellFullscreen() {
    var f = $('#framewrap iframe');
    if (!f || !f.contentWindow || !state.framePage) return;
    try { f.contentWindow.postMessage({ type: 'merlin-fullscreen', v: 1, on: fullscreenNow() }, '*'); } catch (e) { /* gone */ }
  }

  function fullscreenRequest(f, d) {
    if (d.on === false) return leaveFullscreen();
    var box = fsBox();
    if (d.on !== true || fullscreenNow() || !box || !box.requestFullscreen || !personActed()) return tellFullscreen();
    try {
      box.requestFullscreen().then(null, tellFullscreen);
    } catch (e) { tellFullscreen(); }
  }

  /* A shared page asks to show another page of its own entry (section 8 at the top), or asks for
     a photo (section 9). */
  function onFrameMessage(e) {
    var pf = dr.box && !dr.box.hidden ? dr.box.querySelector('iframe.dwpage') : null;
    if (pf && pf.contentWindow && e.source === pf.contentWindow) return drFrameMessage(pf, e);
    var f = $('#framewrap iframe');
    if (!f || !f.contentWindow) return;
    var d0 = e.data;
    /* the post window (section 12) also takes its message from the board one frame down */
    if (d0 && typeof d0 === 'object' && d0.type === 'merlin-preview') return previewMessage(f, e);
    if (e.source !== f.contentWindow) return;
    /* The shared page is sandboxed, so its messages come from origin "null". A page with a real
       origin in the same frame (the shared page moved its frame elsewhere) is not it. */
    if (e.origin !== 'null') return;
    if (!state.framePage || typeof state.frameKey !== 'string') return;
    var key = state.frameKey.split('|');
    /* project|<project id>: a project's own page and its three buttons (section 15) */
    if (key.length === 2 && key[0] === 'project') return pageAct(key[1], e.data, e.userActivation);
    /* shared|<entry>|<module> (section 7) or own|<entry>|<add-on> (a `show: own` entry's page) */
    if (key.length !== 3 || (key[0] !== 'shared' && key[0] !== 'own') || !/^[0-9a-f]{12}$/.test(key[1])) return;
    var d = e.data;
    if (!d || typeof d !== 'object' || d.v !== 1) return;
    if (d.type === 'merlin-media') return mediaRequest(f, key[1], d);
    if (d.type === 'merlin-download') return downloadRequest(f, key[1], d);
    if (d.type === 'merlin-fullscreen') return fullscreenRequest(f, d);
    if (key[0] !== 'shared' || d.type !== 'merlin-open-page') return;
    if (typeof d.page !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/.test(d.page)) return;
    var sh = findShared(key[1], d.page);
    if (!sh || sh.module.id === key[2]) return;
    location.hash = '#shared/' + sh.entry.id + '/' + encodeURIComponent(sh.module.id);
  }

  function tellFrame() {
    var f = $('#framewrap iframe');
    if (!f || !state.frameSrc) return;
    try {
      /* A page from the business folder runs with no origin of its own, so a message aimed at an
         address never reaches it: it gets "*", and the message carries only the look. */
      var origin = state.framePage ? '*' : new URL(state.frameSrc).origin;
      var msg = { type: 'merlin-home', v: 1, look: SETTINGS.look };
      /* a project's own page shows its buttons only once the home says which it takes (section 15) */
      if (state.framePage && /^project\|[^|]+$/.test(state.frameKey || '')) msg.buttons = PAGE_ACTS.slice();
      f.contentWindow.postMessage(msg, origin);
    } catch (e) { /* the frame is gone or on an address that takes no message */ }
  }

  function drawSwitch(a, pre, chosen) {
    var seg = $('#segSample');
    var many = pre && a.samples.length > 1;
    seg.hidden = !many;
    if (many && seg.dataset.addon === a.id && $$('#segSample button').length === a.samples.length) {
      setSeg('segSample', chosen ? chosen.id : '');  /* keep the buttons, and the focus on the one pressed */
      return;
    }
    seg.textContent = '';
    seg.dataset.addon = many ? a.id : '';
    if (!many) return;
    a.samples.forEach(function (s) {
      var b = el('button', null, s.label);
      b.type = 'button';
      b.dataset.v = s.id;
      b.setAttribute('aria-pressed', chosen && chosen.id === s.id ? 'true' : 'false');
      seg.appendChild(b);
    });
  }

  function chooseSample(id) {
    var a = addonById($('#segSample').dataset.addon);
    if (!a || !a.samples.length) return;
    var h = '#' + a.id + (id && id !== a.samples[0].id ? '/' + encodeURIComponent(id) : '');
    if (location.hash !== h) location.replace(h);
  }

  function drawBanner(a, pre, chosen) {
    var bar = $('#prebar');
    var locked = !!pre && a.state !== 'activated' && a.state !== 'bought-not-installed';
    /* A locked add-on gets the sales card over its dimmed sample instead of the bar
       (free-home-first-view, 2026-12-11). The bar stays for "is on" and "bought, not installed". */
    bar.hidden = !pre || locked;
    $('#framewrap').classList.toggle('pre', !!pre);
    $('#framewrap').classList.toggle('sold', locked);
    drawSwitch(a, pre, chosen);
    /* the sample switch sits in the card when the card shows, in the bar otherwise */
    var seg = $('#segSample');
    var home = locked ? $('#sellSamp') : bar;
    if (seg && home && seg.parentNode !== home) {
      if (locked) home.appendChild(seg); else bar.insertBefore(seg, $('#preGo'));
    }
    drawSell(locked ? a : null);
    bar.classList.toggle('on', !!pre && a.state === 'activated');
    if (!pre || locked) return;
    var words = ADDON_WORDS[a.id] || {};
    var go = $('#preGo');
    if (a.state === 'activated') {
      $('#preT').textContent = a.name + ' is on.';
      $('#preS').textContent = words.on || '';
      go.hidden = true;
    } else {
      $('#preT').textContent = a.name + ' is part of your account but not installed on this computer.';
      $('#preS').textContent = 'Say: install my Moxley tools.';
      go.hidden = true;
    }
    $('#preS').hidden = !$('#preS').textContent;
  }

  /* ---------------------------------------------------------------- the sales card */

  var sellState = { addon: null, aud: null };

  function sellWords(a) {
    var w = SELL[a.id];
    if (w) return w;
    var x = ADDON_WORDS[a.id] || {};
    return { kicker: a.name + ' · add-on', title: a.name, lead: x.blurb || x.sample || '', today: [],
      go: 'See ' + a.name, url: a.product_page };
  }

  function drawSell(a) {
    var box = $('#sell');
    $('#dimfade').hidden = !a;
    box.hidden = !a;
    sellState.addon = a ? a.id : null;
    if (!a) return;
    var w = sellWords(a);
    var auds = Array.isArray(w.audiences) ? w.audiences : null;
    var aud = null;
    if (auds) {
      aud = auds.filter(function (x) { return x.id === sellState.aud; })[0] || auds[0];
      sellState.aud = aud.id;
    }
    var part = aud || w;
    $('#sellK').textContent = w.kicker || '';
    $('#sellT').textContent = w.title || '';
    $('#sellL').textContent = part.lead || w.lead || '';
    var sw = $('#sellAud');
    sw.textContent = '';
    sw.hidden = !auds;
    (auds || []).forEach(function (x) {
      var b = el('button', null, x.label);
      b.type = 'button';
      b.dataset.v = x.id;
      b.setAttribute('aria-pressed', x.id === aud.id ? 'true' : 'false');
      sw.appendChild(b);
    });
    var ul = $('#sellToday');
    ul.textContent = '';
    (part.today || []).forEach(function (r) { ul.appendChild(add(el('li'), el('b', null, r[0] + '.'), document.createTextNode(' ' + r[1]))); });
    $('#sellWorks').textContent = w.works || '';
    $('#sellWorks').hidden = !w.works;
    $('#sellSamp').hidden = !$('#sellSamp').querySelector('button');
    var url = onSite(part.url) ? part.url : (onSite(w.url) ? w.url : null);
    /* The landing page opens in the computer's own browser through the server (openAddress), the
       route the Guides window's "Open in tab" takes. The Claude pane loads a new-tab link or a
       window.open in the home's own tab, so the home would be gone (click test, 2026-12-11). */
    var go = $('#sellGo');
    go.hidden = !url;
    go.dataset.url = url || '';
    $('#sellGo span').textContent = part.go || w.go || '';
  }

  /* ---------------------------------------------------------------- the Guides window */

  var gwOpener = null;

  function gwOpen() {
    var box = $('#gw');
    if (!box) { openAddress(GUIDES); return; }
    gwOpener = document.activeElement;
    var body = $('#gwBody');
    if (!body.querySelector('iframe')) {
      var f = document.createElement('iframe');
      f.title = 'Moxley guides';
      f.src = GUIDES;
      f.setAttribute('referrerpolicy', 'no-referrer');
      body.appendChild(f);
    }
    box.hidden = false;
    requestAnimationFrame(function () { box.classList.add('on'); });
    var t = $('#gwTab');
    if (t && t.focus) t.focus();
  }

  function gwClose() {
    var box = $('#gw');
    if (!box || box.hidden) return false;
    box.classList.remove('on');
    box.hidden = true;
    if (gwOpener && gwOpener.focus) gwOpener.focus();
    gwOpener = null;
    return true;
  }

  /* ---------------------------------------------------------------- the top menu fits its width */

  /* The top menu measures itself and drops words in steps until everything fits: "full" (every
     word), "compact" (only the page you are on keeps its word), "icons" (no words, smaller logo).
     It replaced the fixed 620px and 780px rules, which left Guides half off the edge of a
     640px pane (free-home-first-view, 2026-12-11). */
  var FITS = ['full', 'compact', 'icons', 'tight'];

  function fitBar() {
    var bar = $('.topbar');
    if (!bar || !bar.setAttribute || typeof bar.scrollWidth !== 'number') return;
    for (var i = 0; i < FITS.length; i++) {
      bar.setAttribute('data-fit', FITS[i]);
      if (bar.scrollWidth <= bar.clientWidth + 1) return;
    }
    /* Still too wide: the tight form, scrolling inside the bar (ENG132, 2026-12-20). */
    bar.setAttribute('data-fit', 'tight scroll');
  }

  /* ---------------------------------------------------------------- the post window (section 12) */

  var CARD_KEY = /^[0-9]{4}-[0-9]{2}-[0-9]{2}-[a-z]{2,4}-[0-9]{1,2}$/;
  var PV_PLATS = {
    instagram: { label: 'Instagram', cut: 'Instagram shows the first 125 characters. Below the dashed line is behind “… more”.',
      surfs: ['reel', 'feed45'], caption: 'Instagram caption' },
    facebook: { label: 'Facebook', cut: 'Facebook shows the first 250 characters on a phone. Below the dashed line is behind “See more”.',
      surfs: ['feed45', 'reel'], caption: 'Facebook post' },
    linkedin: { label: 'LinkedIn', cut: 'LinkedIn shows the first 210 characters on a computer, 140 on a phone. Below the dashed line is behind “more”.',
      surfs: ['single', 'square'], caption: 'LinkedIn post' }
  };
  var PV_SURFS = {
    reel: { label: 'Reel', ar: 9 / 16, reel: true }, feed45: { label: 'Feed 4:5', ar: 4 / 5 },
    feed11: { label: 'Feed 1:1', ar: 1 }, single: { label: 'Card 1200×627', ar: 1200 / 627 },
    square: { label: 'Square', ar: 1 }, doc: { label: 'Document', ar: 1 }
  };
  var PV_CODES = { ig: 'instagram', fb: 'facebook', li: 'linkedin' };
  var PV_PUB = ['pub', 'published', 'posted', 'live'];
  var PV_LOCKED = 'Posted. Its words can’t change here.';
  var PV_NOTE = 'Not saved: ';
  var PV_SCHEDULED = 'Saving changes the draft, not the post already scheduled. It keeps its old words until it is scheduled again.';
  var PV_TIMEOUT = 20000;
  var pv = { box: null, open: false, key: null, seq: 0, cards: [], stages: [], src: null, data: null,
    post: null, surf: null, chain: null, conflict: false, closing: null, made: {}, view: null, goTo: null };

  function pvText(v, max) {
    return typeof v === 'string' ? v.slice(0, max) : '';
  }

  /* The board's card list and stage ladder (section 12), every field type checked and cut to size.
     A card that breaks the key or the date is dropped. */
  function cleanCards(list) {
    var out = [], seen = {};
    if (!Array.isArray(list)) return out;
    list.slice(0, 1000).forEach(function (c) {
      if (!c || typeof c !== 'object' || typeof c.key !== 'string' || !CARD_KEY.test(c.key) || seen[c.key]) return;
      if (typeof c.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(c.date)) return;
      seen[c.key] = true;
      var links = [];
      (Array.isArray(c.links) ? c.links : []).slice(0, 4).forEach(function (l) {
        if (l && typeof l.url === 'string' && l.url.length <= 200 && /^https:\/\/[^\s]+$/.test(l.url)) {
          links.push({ label: pvText(l.label, 200), url: l.url });
        }
      });
      out.push({ key: c.key, n: typeof c.n === 'number' && isFinite(c.n) ? Math.floor(c.n) : null, date: c.date,
        time: pvText(c.time, 20), ch: pvText(c.ch, 8), chName: pvText(c.chName, 40), format: pvText(c.format, 80),
        topic: pvText(c.topic, 300), stage: pvText(c.stage, 20), result: pvText(c.result, 200),
        warn: pvText(c.warn, 200), links: links });
    });
    return out;
  }

  function cleanStages(list) {
    var out = [];
    (Array.isArray(list) ? list : []).slice(0, 12).forEach(function (s) {
      if (!s || typeof s.name !== 'string' || !s.name) return;
      out.push({ name: s.name.slice(0, 20), color: typeof s.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(s.color) ? s.color : null });
    });
    return out;
  }

  function pvCard(key) {
    for (var i = 0; i < pv.cards.length; i++) if (pv.cards[i].key === key) return pv.cards[i];
    return null;
  }

  function pvStage(card) {
    if (!card || !card.stage) return null;
    var low = card.stage.toLowerCase();
    for (var i = 0; i < pv.stages.length; i++) if (pv.stages[i].name.toLowerCase() === low) return pv.stages[i];
    return { name: card.stage, color: null };
  }

  function pvIsPub(card) {
    return !!(card && PV_PUB.indexOf(String(card.stage || '').toLowerCase()) >= 0);
  }

  /* The Marketing tab's own page: a page from the business folder (marketing|own) or a `show: own`
     entry's page (own|<entry>|marketing). Never a sample, a shared page or another add-on. */
  function pvFrameOk() {
    if (!state.framePage || typeof state.frameKey !== 'string') return false;
    return state.frameKey === 'marketing|own' || /^own\|[0-9a-f]{12}\|marketing$/.test(state.frameKey);
  }

  function pvSourceOk(f, src) {
    if (!src) return false;
    if (src === f.contentWindow) return true;
    try { return src.parent === f.contentWindow; } catch (e) { return false; }  /* one level only */
  }

  function previewMessage(f, e) {
    var d = e.data;
    if (e.origin !== 'null' || d.v !== 1 || !pvFrameOk() || !pvSourceOk(f, e.source)) return;
    if (d.ready === true) {
      pv.cards = cleanCards(d.cards);
      pv.stages = cleanStages(d.stages);
      pv.src = e.source;
      if (pv.open) pvDraw();
      else if (pv.goTo) {   /* opened from a draft: the calendar shows that post's own card */
        var want = pv.goTo;
        pv.goTo = null;
        setTimeout(function () { pvTell({ closed: want }); }, 400);
      }
      return;
    }
    if (typeof d.open !== 'string' || !CARD_KEY.test(d.open) || !personActed()) return;
    pv.src = e.source;
    try { e.source.postMessage({ type: 'merlin-preview', v: 1, ack: d.open, ok: true }, '*'); } catch (x) { /* gone */ }
    pvOpen(d.open, true);
  }

  function pvTell(msg) {
    if (!pv.src) return;
    msg.type = 'merlin-preview';
    msg.v = 1;
    try { pv.src.postMessage(msg, '*'); } catch (e) { /* the board is gone */ }
  }

  function pvSetHash(h) {
    if (location.hash === h) return;
    try { if (history.replaceState) history.replaceState(null, '', h); } catch (e) { /* no history here */ }
  }

  function pvHere() {
    return location.pathname.replace(/[^/]*$/, '');
  }

  function pvMediaUrl(key, m) {
    if (!m || typeof m.url !== 'string') return null;
    var want = pvHere() + 'post/' + key + '/media/';
    if (m.url.indexOf(want) !== 0 || !/^[a-z0-9-]+\/[0-9]{1,3}$/.test(m.url.slice(want.length))) return null;
    return m.url;
  }

  function pvBtn(cls, label, text) {
    var b = el('button', cls, text);
    b.type = 'button';
    if (label) { b.setAttribute('aria-label', label); b.title = label; }
    return b;
  }

  /* Built once, on the first open, outside main so it sits over the menus too. */
  function pvBuild() {
    if (pv.box) return pv.box;
    var box = el('div', 'pv');
    box.id = 'pv';
    box.hidden = true;
    var scrim = el('div', 'pv-scrim');
    scrim.id = 'pvScrim';
    var win = el('div', 'pv-win');
    win.id = 'pvWin';
    win.setAttribute('role', 'dialog');
    win.setAttribute('aria-modal', 'true');
    win.setAttribute('aria-labelledby', 'pvTitle');

    var top = el('div', 'pv-top');
    var head = el('div', 'pv-head');
    var kick = el('div', 'pv-kick');
    kick.id = 'pvKick';
    var title = el('div', 'pv-title');
    title.id = 'pvTitle';
    add(head, kick, title);
    var tag = el('span', 'pv-tag');
    tag.id = 'pvTag';
    var chan = el('span', 'pv-seg');
    chan.id = 'pvChan';
    chan.setAttribute('role', 'group');
    chan.setAttribute('aria-label', 'Channel');
    var surf = el('span', 'pv-seg');
    surf.id = 'pvSurf';
    surf.setAttribute('role', 'group');
    surf.setAttribute('aria-label', 'How it shows');
    var prev = pvBtn('pv-ic', 'Previous post on the calendar', '‹');
    prev.id = 'pvPrev';
    var next = pvBtn('pv-ic', 'Next post on the calendar', '›');
    next.id = 'pvNext';
    var close = pvBtn('pv-ic', 'Close', '✕');
    close.id = 'pvClose';
    var big = pvBtn('pv-ic', 'Full screen: zoom in and move around', '⤢');
    big.id = 'pvBig';
    big.hidden = true;
    add(top, head, tag, el('span', 'pv-sp'), chan, surf, big, prev, next, close);

    var body = el('div', 'pv-body');
    var left = el('div', 'pv-left');
    /* the choices in one row over both columns, so the post keeps the height */
    var tools = el('div', 'pp-tools');
    tools.id = 'pvTools';
    var rowTop = add(el('div', 'pp-top'), tools);
    var sw = el('div', 'pp-sw');
    sw.id = 'pvSw';
    var stage = el('div', 'pp-stage');
    stage.id = 'pvShot';
    add(left, sw, stage);
    var key = el('div', 'pp-keybox');
    key.id = 'pvKey';

    var words = el('div', 'pv-words');
    var wl = el('label', 'pv-kick');
    wl.id = 'pvWordsLab';
    wl.setAttribute('for', 'pvText');
    var ta = el('textarea', 'pv-text');
    ta.id = 'pvText';
    ta.setAttribute('spellcheck', 'true');
    var line = el('div', 'pp-foldline', '');
    line.id = 'pvFold';
    line.hidden = true;
    line.setAttribute('aria-hidden', 'true');
    var tbox = add(el('div', 'pp-textbox'), ta, line);
    var lock = el('div', 'pv-lock');
    lock.id = 'pvLock';
    var foot = el('div', 'pv-foot');
    var saved = el('span', 'pv-saved');
    saved.id = 'pvSaved';
    saved.setAttribute('role', 'status');
    var count = el('span', 'pv-count');
    count.id = 'pvCount';
    var cut = el('span', 'pv-cut');
    cut.id = 'pvCut';
    add(foot, saved, count, cut);
    var sched = el('div', 'pv-sched');
    sched.id = 'pvSched';
    var place = el('div', 'pv-place');
    place.id = 'pvPlace';
    add(words, key, wl, tbox, lock, foot, sched, place);
    add(body, left, words);

    var hint = el('div', 'pv-hint', 'Changes save when you click outside the words. ← → move through the slides. ‹ › at the top move to the next post on the calendar. Esc closes.');
    add(win, top, rowTop, body, hint);
    add(box, scrim, win);
    document.body.appendChild(box);
    pv.box = box;

    scrim.addEventListener('click', function () { pvClose(); });
    close.addEventListener('click', function () { pvClose(); });
    prev.addEventListener('click', function () { pvStep(-1); });
    next.addEventListener('click', function () { pvStep(1); });
    big.addEventListener('click', pvBig);
    chan.addEventListener('click', function (e) {
      var b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.card && b.dataset.card !== pv.key) { pvGo(b.dataset.card); return; }
      if (b.dataset.post) pvFlush().then(function (ok) { if (ok !== false) pvPickPost(b.dataset.post); });
    });
    surf.addEventListener('click', function (e) {
      var b = e.target.closest('button');
      if (b && b.dataset.v && b.dataset.v !== pv.surf) { pv.surf = b.dataset.v; pvDrawShot(); pvDrawSegs(); }
    });
    ta.addEventListener('blur', function () { pvFlush(); });
    ta.addEventListener('input', pvCount);
    ta.addEventListener('scroll', pvFold);
    ta.addEventListener('mousedown', pvUnconflict);
    ta.addEventListener('keydown', pvUnconflict);
    pv.view = ppCreate({ id: 'pp', tools: tools, sw: sw, stage: stage, key: key,
      calendar: function () { return pvCalendar(); },
      openCalendar: function () { pvClose(); } });
    win.addEventListener('keydown', pvKeys);
    return box;
  }

  function pvKeys(e) {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); if (!zvClose()) pvClose(); return; }
    if (pv.view && pv.view.key(e)) { e.preventDefault(); return; }
    if (e.key !== 'Tab') return;
    var list = $$('#pvWin button, #pvWin input, #pvWin textarea, #pvWin [tabindex]').filter(function (n) {
      return !n.disabled && !n.hidden && n.offsetParent !== null;
    });
    if (!list.length) return;
    var first = list[0], last = list[list.length - 1], at = document.activeElement;
    if (e.shiftKey && at === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && at === last) { e.preventDefault(); first.focus(); }
  }

  /* Open the window on one card. FROM_CLICK: the board asked; the address follows by replaceState. */
  function pvOpen(key, fromClick) {
    if (!CARD_KEY.test(key)) return;
    var box = pvBuild();
    if (pv.open && pv.key !== key) pvFlush();
    closePop();  /* one overlay at a time */
    if (!pv.open) {
      var a = document.activeElement;
      pv.opener = a && a !== document.body ? a : null;
    }
    pv.open = true;
    pv.key = key;
    pv.seq++;
    pv.data = null;
    pv.post = null;
    pv.conflict = false;
    pv.surf = null;
    if (fromClick) pvSetHash('#marketing/post/' + key);
    clearTimeout(pv.closing);
    box.hidden = false;
    box.classList.remove('off');
    setTimeout(function () { if (pv.open && pv.box) pv.box.classList.add('on'); }, 10);
    setTimeout(function () { if (pv.open) { pv.view.fit(); pvFold(); } }, 220);  /* again once the window has its size */
    pvDraw();
    var c = $('#pvClose');
    if (c && c.focus) c.focus();
    pvLoad(key, pv.seq);
  }

  function pvLoad(key, seq, keepText) {
    var url = pvHere() + 'post/' + key + '.json';
    return fetchFor(url, PV_TIMEOUT, function (r) { return r.ok && r.status === 200 ? r.json() : null; })
      .then(function (doc) { return doc; }, function () { return null; })
      .then(function (doc) {
        if (!pv.open || pv.seq !== seq || pv.key !== key) return;
        var posts = doc && doc.card === key && Array.isArray(doc.posts) ? doc.posts.filter(function (p) {
          return p && typeof p.id === 'string' && PV_PLATS[p.plat];
        }) : null;
        pv.data = { failed: !posts, posts: posts || [] };
        var keepId = pv.post && pv.post.id;
        pv.post = null;
        pv.data.posts.forEach(function (p) {
          p.sent = typeof p.text === 'string' ? p.text : '';
          if (p.id === keepId) pv.post = p;
        });
        if (!pv.post) pv.post = pv.data.posts[0] || null;
        if (!keepText) pv.surf = null;  /* the post's own surface first */
        pvDraw(keepText);
      });
  }

  function pvPickPost(id) {
    if (!pv.data) return;
    pv.data.posts.forEach(function (p) { if (p.id === id) pv.post = p; });
    pv.surf = null;
    pv.conflict = false;
    pvDraw();
  }

  function pvGo(key) {
    /* a save that failed keeps the window on this card, with its words and the reason */
    pvFlush().then(function (ok) { if (pv.open && ok !== false) pvOpen(key, true); });
  }

  function pvStep(d) {
    var i = -1;
    for (var j = 0; j < pv.cards.length; j++) if (pv.cards[j].key === pv.key) i = j;
    var t = pv.cards[i + d];
    if (i >= 0 && t) pvGo(t.key);
  }

  function pvClose(quiet) {
    if (!pv.open) return Promise.resolve();
    var key = pv.key;
    var done = pvFlush();
    pv.open = false;
    pv.seq++;
    pv.view.stop();
    var box = pv.box;
    box.classList.remove('on');
    box.classList.add('off');
    clearTimeout(pv.closing);
    pv.closing = setTimeout(function () { if (!pv.open) { box.hidden = true; box.classList.remove('off'); } }, 130);
    try { window.MERLIN_PREVIEW_READY = null; } catch (e) { /* read only */ }
    if (quiet) return done;
    pvSetHash('#marketing');
    var f = $('#framewrap iframe');
    var back = pv.opener && pv.opener.focus ? pv.opener : f;
    if (back && back.focus) { try { back.focus(); } catch (e) { /* gone */ } }
    pvTell({ closed: key });
    return done;
  }

  /* ---------- drawing */

  function pvDraw(keepText) {
    if (!pv.box) return;
    var card = pvCard(pv.key);
    var plat = pv.post ? pv.post.plat : card ? PV_CODES[card.ch] : PV_CODES[pv.key.split('-')[3]];
    var d = ymd(pv.key);
    var when = d ? DAYS[d.getDay()].slice(0, 3) + ' ' + MONTHS[d.getMonth()].slice(0, 3) + ' ' + d.getDate() : pv.key;
    if (card && card.time) when += ' · ' + card.time;
    var kick = ['Calendar'];
    if (card && card.n != null) kick.push('#' + card.n);
    if (!pv.post) kick.push(card && card.chName ? card.chName : plat ? PV_PLATS[plat].label : '');
    if (card && card.topic) kick.push(card.topic);
    $('#pvKick').textContent = kick.filter(Boolean).join(' · ');
    $('#pvTitle').textContent = when;
    var st = pvStage(card);
    var tag = $('#pvTag');
    tag.textContent = st ? st.name : 'Stage unknown';
    tag.classList.toggle('none', !st || !st.color);
    if (tag.style.setProperty) tag.style.setProperty('--stage', st && st.color ? st.color : '#9aa9c3');
    var i = pv.cards.indexOf(card);
    $('#pvPrev').disabled = !card || i <= 0;
    $('#pvNext').disabled = !card || i < 0 || i >= pv.cards.length - 1;
    if (!pv.surf) {
      var own = pv.post && PV_SURFS[pv.post.surf] ? pv.post.surf : null;
      pv.surf = own || (plat ? PV_PLATS[plat].surfs[0] : 'feed45');
    }
    pvDrawSegs();
    pvDrawShot();
    pvDrawWords(card, plat, keepText);
    pv.view.fit();
    pvReady();
  }

  function pvLabel(card, plat) {
    var name = card && card.chName ? card.chName : plat ? PV_PLATS[plat].label : 'Post';
    return name + (card && card.n != null ? ' #' + card.n : '');
  }

  function pvDrawSegs() {
    var card = pvCard(pv.key);
    var chan = $('#pvChan');
    chan.textContent = '';
    var posts = pv.data ? pv.data.posts : [];
    if (posts.length) {
      posts.forEach(function (p) {
        var b = pvBtn(null, null, PV_PLATS[p.plat].label + (card && card.n != null ? ' #' + card.n : ''));
        b.dataset.post = p.id;
        b.setAttribute('aria-pressed', p === pv.post ? 'true' : 'false');
        chan.appendChild(b);
      });
    } else {
      var only = pvBtn(null, null, pvLabel(card, pv.post ? pv.post.plat : card ? PV_CODES[card.ch] : null));
      only.dataset.card = pv.key;
      only.setAttribute('aria-pressed', 'true');
      chan.appendChild(only);
    }
    if (card && card.topic) {
      pv.cards.forEach(function (o) {
        if (o.key === card.key || o.date !== card.date || o.topic !== card.topic) return;
        var b = pvBtn(null, null, pvLabel(o, PV_CODES[o.ch]));
        b.dataset.card = o.key;
        b.setAttribute('aria-pressed', 'false');
        chan.appendChild(b);
      });
    }
    var plat = pv.post ? pv.post.plat : card ? PV_CODES[card.ch] : null;
    var surf = $('#pvSurf');
    surf.textContent = '';
    ppSurfs(surf, plat, pv.surf, pv.post && pv.post.media);
  }

  /* ---------- the preview both windows share (shell/post-view.js, ENG198) */

  /* The ways this post can show, as buttons. Pictures never show as a Reel, so with one way left
     there is nothing to choose and no row. */
  function ppSurfs(seg, plat, now, media) {
    seg.textContent = '';
    var pictures = Array.isArray(media) && media.length && !media.some(function (m) { return m && m.video; });
    var list = (plat ? PV_PLATS[plat].surfs : [now]).filter(function (s) { return !(pictures && s === 'reel'); });
    if (list.indexOf(now) < 0) list.unshift(now);
    seg.hidden = list.length < 2;
    list.forEach(function (s) {
      if (!PV_SURFS[s]) return;
      var b = pvBtn(null, null, PV_SURFS[s].label);
      b.dataset.v = s;
      b.setAttribute('aria-pressed', s === now ? 'true' : 'false');
      seg.appendChild(b);
    });
  }

  /* The screens of this computer, read by the server (screens.json), and the sizes the person
     checked with a bank card, kept in this browser per screen. */
  var ss = { list: null, busy: false, at: 0, views: [] };
  function ssKey() { return 'moxley-home-screens'; }
  function ssSaved() {
    try {
      var o = JSON.parse(window.localStorage.getItem(ssKey()) || '{}');
      return o && typeof o === 'object' && !Array.isArray(o) ? o : {};
    } catch (e) { return ss.kept || {}; }
  }
  function ssSave(key, v) {
    var o = ssSaved();
    if (v > 0) o[key] = v; else delete o[key];
    ss.kept = o;
    try { window.localStorage.setItem(ssKey(), JSON.stringify(o)); } catch (e) { /* kept for this visit only */ }
  }
  function ssLoad() {
    if (ss.busy) return;
    ss.busy = true;
    ss.at = Date.now();
    fetchFor(pvHere() + 'screens.json', PV_TIMEOUT, function (r) { return r.ok && r.status === 200 ? r.json() : null; })
      .then(function (d) { return d; }, function () { return null; })
      .then(function (d) {
        ss.busy = false;
        ss.list = d && Array.isArray(d.screens) ? d.screens : [];
        ss.views.forEach(function (v) { v.redraw(); });
      });
  }
  function ssEnv() {
    var sc = window.screen || {};
    var me = { w: sc.width, h: sc.height, x: sc.availLeft, y: sc.availTop };
    var known = ss.list && ss.list.some(function (s) { return Math.abs(s.w - me.w) <= 1 && Math.abs(s.h - me.h) <= 1; });
    if (!ss.list || (!known && Date.now() - ss.at > 5000)) ssLoad();   /* a screen plugged in since */
    return { screen: me, dpr: window.devicePixelRatio, screens: ss.list || [], saved: ssSaved(), wait: !ss.list };
  }

  function ppCreate(o) {
    o.env = ssEnv;
    o.checked = ssSave;
    var v = window.MoxleyPostView.create(o);
    ss.views.push(v);
    return v;
  }

  /* Who the preview says is posting: the record's own account name, else the business. */
  function ppName(post) {
    var b = (HOME && HOME.business) || {};
    return pvText(post && post.account, 60) || pvText(b.name, 60) || base(b.folder);
  }

  /* Why the calendar cannot open for this add-on state, or null when the add-on is on. */
  function calLocked() {
    var a = addonById('marketing');
    if (a && a.state === 'activated') return null;
    var name = a ? a.name : 'Moxley for Marketing';
    return a && a.state === 'bought-not-installed'
      ? 'The calendar comes with ' + name + '. It is part of your account but not installed on this computer. Say: install my Moxley tools.'
      : 'The calendar comes with the marketing add-on, ' + name + '. The preview is yours to keep using without it.';
  }

  function pvCalendar() {
    var why = calLocked();
    return why ? { on: false, line: why } : { on: true };
  }

  /* The content calendar of a draft's project: the client's shared page or the home's own
     Marketing page. {on, line, go}. */
  function drCalendar(d) {
    var why = calLocked();
    if (why) return { on: false, line: why };
    if (!dr.posts) return { on: false, line: '' };   /* still opening: nothing is known yet */
    var go = drBackground(d), a = addonById('marketing');
    if (go.indexOf('#shared/') !== 0 && go !== '#marketing') go = a && a.page && drCard() ? '#marketing' : null;
    if (go && go.indexOf('#shared/') === 0 && !/\/marketing$/.test(go)) go = null;
    return go ? { on: true, go: go } : { on: false, line: 'This project has no content calendar yet. Ask Claude to set one up.' };
  }

  /* Opens it, and once the calendar says it is ready, asks it to show the post's own card. */
  function calOpen(go, card) {
    pv.goTo = card || null;
    dr.wantCal = true;
    if (location.hash === go) route(); else location.hash = go;
  }

  function pvDrawShot() {
    var card = pvCard(pv.key), post = pv.post, note = null;
    var media = (post && Array.isArray(post.media) ? post.media : []).map(function (m) {
      return { url: pvMediaUrl(pv.key, m), video: !!(m && m.video), name: m && m.name ? String(m.name) : '' };
    }).filter(function (m) { return m.url; });
    if (!pv.data) {
      note = { head: 'Opening the post…' };
    } else if (!post && pvIsPub(card)) {
      note = { head: 'Posted. No copy of its picture or words is on this computer.', line: card.result ? 'How it did: ' + card.result : null };
    } else if (!media.length) {
      var plat = post ? PV_PLATS[post.plat].label : card ? (card.chName || 'this channel') : 'this channel';
      note = { head: pv.data.failed ? 'This post could not be read.' : 'No picture or video yet',
        line: pv.data.failed ? 'Ask Claude to open your Moxley home again.' : 'When this slot gets its picture or video, it shows here, the way ' + plat + ' will show it.' };
    }
    pv.view.draw({ id: pv.key + '|' + (post ? post.id : ''), plat: post ? post.plat : 'instagram', surf: pv.surf, name: ppName(post),
      caption: $('#pvText').value || '', media: media, note: note });
    $('#pvBig').hidden = !(pv.view.current() && !pv.view.current().video);
  }

  /* zoom-viewer 2026-12-11 */
  function pvBig() {
    var m = pv.view.current();
    if (m && m.url && !m.video) zvOpen('image', m.url, m.name);
  }

  /* The dashed line in the words, where the platform hides the rest. */
  function pvFold() {
    if (!pv.box || !pv.open) return;
    window.MoxleyPostView.foldLine($('#pvText'), $('#pvFold'), $('#pvText').value || '', window.MoxleyPostView.LIMIT[pv.post ? pv.post.plat : 'instagram']);
  }

  function pvLock(text) {
    var ta = $('#pvText');
    ta.readOnly = !!text;
    if (text) ta.setAttribute('readonly', ''); else ta.removeAttribute('readonly');
    $('#pvLock').textContent = text || '';
    $('#pvLock').hidden = !text;
  }

  function pvSaved(text, bad) {
    var s = $('#pvSaved');
    s.textContent = text || '';
    s.classList.toggle('bad', !!bad);
  }

  function pvDrawWords(card, plat, keepText) {
    var ta = $('#pvText');
    var post = pv.post;
    var info = plat ? PV_PLATS[plat] : null;
    var pub = pvIsPub(card);
    var known = !!card;
    var reason = null;
    if (!keepText) ta.value = post && typeof post.text === 'string' ? post.text : '';
    pvSaved('');
    $('#pvSched').hidden = true;
    $('#pvPlace').textContent = '';
    ta.placeholder = '';
    if (!pv.data) {
      $('#pvWordsLab').textContent = info ? info.caption : 'Words';
      reason = 'Opening…';
      pvLock(reason);
      $('#pvLock').hidden = true;
    } else if (post) {
      $('#pvWordsLab').textContent = (info ? info.caption : 'Words') + (pub ? '' : ' · click to edit');
      if (pub) reason = PV_LOCKED;
      else if (post.editable !== true) reason = typeof post.editable === 'string' ? post.editable : 'These words can’t change here.';
      else if (!known) reason = 'Waiting for the calendar before the words can change.';
      else if (!ACTIONS.post_words) reason = 'Saving is not set up. Ask Claude to open your Moxley home again.';
      pvLock(reason);
      if (post.problem) pvSaved(post.problem, true);
      if (post.wordsFile) $('#pvPlace').textContent = (post.wordsPlace ? post.wordsPlace + '/' : '') + post.wordsFile;
      if (!reason && card && String(card.stage).toLowerCase() === 'scheduled') {
        $('#pvSched').textContent = PV_SCHEDULED;
        $('#pvSched').hidden = false;
      }
    } else if (pub) {
      $('#pvWordsLab').textContent = (info ? info.caption : 'Words') + ' · posted';
      pvLock(PV_LOCKED);
      if (card.warn) pvSaved(card.warn, true);
      if (card.links.length) $('#pvPlace').textContent = card.links.map(function (l) { return l.url; }).join('  ');
    } else {
      /* the empty viewer: typed words start a draft for this slot when the box loses focus */
      $('#pvWordsLab').textContent = (info ? info.caption : 'Post') + ' · empty slot';
      if (pv.data.failed) reason = 'This post could not be read.';
      else if (!known) reason = 'Waiting for the calendar before a draft can start.';
      else if (!info) reason = 'Ask Claude to start this post.';
      else if (!ACTIONS.post_create) reason = 'Ask Claude to start this post.';
      ta.placeholder = reason ? '' : 'No words yet. Start writing here, or ask Claude to draft this slot. What you type is saved to a new draft for this slot when you click away.';
      pvLock(reason);
      if (!reason) $('#pvPlace').textContent = 'Will save to outputs/post-previewer/drafts/' + pv.key + '-' + plat + '.txt';
    }
    $('#pvCut').textContent = info ? info.cut : '';
    pvCount();
  }

  function pvCount() {
    var ta = $('#pvText');
    var n = Array.from(ta.value || '').length;
    $('#pvCount').textContent = n + (n === 1 ? ' character' : ' characters');
    pv.view.caption(ta.value || '');
    pvFold();
  }

  function pvReady() {
    var posts = pv.data ? pv.data.posts.map(function (p) {
      return { id: p.id, chars: Array.from(typeof p.text === 'string' ? p.text : '').length, media: (p.media || []).length };
    }) : null;
    try {
      window.MERLIN_PREVIEW_READY = pv.data ? { card: pv.key, posts: posts } : null;
    } catch (e) { /* read only */ }
  }

  /* ---------- saving: on blur, never by a button */

  function pvWords() {
    return String($('#pvText').value || '').replace(/\r\n?/g, '\n').trim();
  }

  /* Every move away (close, Esc, previous, next, a switch) waits on this. It takes what the box
     holds now, at once, so a window that moves on cannot change what is saved, and queues it
     behind any save still running. A queued save checks again before it sends, so the same words
     are never sent twice. */
  function pvFlush() {
    var job = pvJob();
    var run = function () { return job ? pvSave(job) : null; };
    pv.chain = (pv.chain || Promise.resolve()).then(run, run);
    return pv.chain;
  }

  function pvJob() {
    if (!pv.box || !pv.open || !pv.data || $('#pvText').readOnly) return null;
    return { key: pv.key, seq: pv.seq, post: pv.post, card: pvCard(pv.key), words: pvWords() };
  }

  function pvPost(name, params, words) {
    return postTo(ACTIONS[name], params, words);
  }

  function postTo(address, params, words) {
    if (!address) return Promise.resolve({ status: 0, doc: null });
    var url;
    try { url = withParams(address, params); } catch (e) { return Promise.resolve({ status: 0, doc: null }); }
    return fetch(url, { method: 'POST', cache: 'no-store', credentials: 'same-origin', redirect: 'error',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: words })
      .then(function (r) {
        return (r.json ? r.json() : Promise.resolve(null)).then(function (doc) { return { status: r.status, doc: doc }; },
          function () { return { status: r.status, doc: null }; });
      }, function () { return { status: 0, doc: null }; });
  }

  function pvSave(job) {
    var key = job.key, seq = job.seq, post = job.post, card = job.card, words = job.words;
    if (post) {
      if (words === String(post.sent == null ? '\u0000' : post.sent).trim()) return null;
      if (!words) {
        if (pv.post === post) pvSaved(PV_NOTE + 'words can’t be empty here. Your words stay here.', true);
        return null;
      }
      post.sent = words;
      if (pv.post === post) pvSaved('Saving…');
      return pvPost('post_words', { card: key, post: post.id, base: post.base }, words).then(function (r) {
        var here = pv.open && pv.post === post;
        if (r.status === 200 && r.doc && r.doc.ok) {
          post.text = words;
          post.base = r.doc.base;
          if (here) {
            pvSaved('✓ Saved ' + r.doc.savedAt + ' · ' + (r.doc.wordsFile || post.wordsFile || ''));
            pvReady();
          }
          return true;
        } else if (r.status === 409 && r.doc && typeof r.doc.current === 'string') {
          post.text = post.sent = r.doc.current;
          post.base = r.doc.base;
          if (!here) pvLost(card, 'it changed in the file since you opened it.');
          if (here) {
            $('#pvText').value = r.doc.current;
            pv.conflict = true;
            pvLock('Changed in the file since you opened it. These are the file’s words now; yours were not saved. Click here to edit them.');
            pvSaved('');
            pvCount();
          }
          return false;
        }
        post.sent = null;  /* not saved: the next blur tries again */
        var why = (r.doc && r.doc.reason) || 'the home did not answer.';
        if (here) pvSaved(PV_NOTE + why + ' Your words stay here.', true);
        else pvLost(card, why);
        return false;
      });
    }
    /* the empty viewer: the first words start a draft, once */
    if (!words || !card || pvIsPub(card) || pv.made[key]) return null;
    var plat = PV_CODES[card.ch];
    if (!plat) return null;
    pv.made[key] = true;
    if (pv.key === key) pvSaved('Saving…');
    var when = (card.date + ' ' + (card.time || '')).replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 80);
    return pvPost('post_create', { card: key, plat: plat, when: when }, words).then(function (r) {
      var here = pv.open && pv.seq === seq && pv.key === key;
      if (r.status === 200 && r.doc && r.doc.ok) {
        if (!here) return true;
        var note = '✓ Saved ' + r.doc.savedAt + ' · ' + (r.doc.wordsFile || '');
        pvSaved(note);
        return pvLoad(key, seq, true).then(function () { if (pv.key === key) pvSaved(note); return true; });
      }
      pv.made[key] = false;
      var why = (r.doc && r.doc.reason) || 'the home did not answer.';
      if (here) pvSaved(PV_NOTE + why + ' Your words stay here.', true);
      else pvLost(card, why);
      return false;
    });
  }

  /* A save that failed after the window closed: say so, naming the card, since its words are
     no longer on screen. */
  function pvLost(card, why) {
    toast('Not saved' + (card && card.n != null ? ' (#' + card.n + ')' : '') + ': ' + why + ' Open the post again to retry.');
  }

  function pvUnconflict() {
    if (!pv.conflict) return;
    pv.conflict = false;
    pvLock(null);
  }

  /* ---------------------------------------------------------------- router */

  function pageOnFiles(a) {
    var c = {};
    Object.keys(a).forEach(function (k) { c[k] = a[k]; });
    c.page = String(a.page).split('#')[0] + '#files';
    return c;
  }

  function pageOnCalendar(a) {
    var c = {};
    Object.keys(a).forEach(function (k) { c[k] = a[k]; });
    c.page = String(a.page).split('#')[0] + '#calendar';
    return c;
  }

  /* ---------------------------------------------------------------- drafts (draft-previewer 2026-12-08, drafts-popover 2026-12-09)
     #drafts lists the drafts home_drafts.py registered, read fresh from drafts.json on every visit.
     #drafts/<project>/<draft id> opens one: a picture or video in a window over the list, a page draft
     in the frame under the draft bar, keyed as the page it drafts so its photos load the same way.
     Approval happens in the chat, and the session records it. The page writes one thing
     (drafts-done-button 2026-12-11): Done takes the draft on screen off the waiting list, through
     the keyed POST draft_done with project= and draft=, an empty body. Only that draft's status
     changes, to "done"; the rest of its group keeps waiting. */
  var dr = { list: [], view: [], filt: 'draft', who: '', cur: null, n: 0, box: null, seq: 0, opener: null, wantCal: false,
    pp: null, posts: null, at: 0, plat: null, surf: null };
  var DR_KIND = { image: 'Picture', video: 'Video', page: 'Page', email: 'Email', text: 'Text', post: 'Post' };
  /* ---------------------------------------------------------------- zoom viewer (zoom-viewer 2026-12-11)
     A picture or a page draft opens over the whole window from the drafts window or the post
     preview: ⤢ or a click on the picture. Zoom with + and −, the wheel, a pinch or a double click;
     drag to move around. "Whole screen" also asks the browser for the screen, where it allows it. */
  var zv = { box: null, open: false, kind: null, s: 1, x: 0, y: 0, nw: 0, nh: 0, fitted: true, opener: null, drag: null, pts: {} };
  var ZV_MIN = 0.05, ZV_MAX = 10;

  function zvBuild() {
    if (zv.box) return zv.box;
    var box = el('div', 'zv');
    box.id = 'zv';
    box.hidden = true;
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-modal', 'true');
    box.setAttribute('aria-label', 'Full screen view');
    var stage = el('div', 'zv-stage');
    stage.id = 'zvStage';
    var title = el('div', 'zv-title');
    title.id = 'zvTitle';
    var out = pvBtn('zv-b', 'Zoom out', '−');
    var pct = pvBtn('zv-pct', 'Fit to the screen', '100%');
    pct.id = 'zvPct';
    var inn = pvBtn('zv-b', 'Zoom in', '+');
    var one = pvBtn('zv-t', 'Actual size', '1:1');
    one.id = 'zvOne';
    var fs = pvBtn('zv-t', 'Fill the whole screen', 'Whole screen');
    fs.id = 'zvFs';
    var x = pvBtn('zv-b', 'Close full screen', '✕');
    x.id = 'zvClose';
    var bar = add(el('div', 'zv-bar'), out, pct, inn, one, fs, x);
    var hint = el('div', 'zv-hint');
    hint.id = 'zvHint';
    add(box, stage, title, bar, hint);
    document.body.appendChild(box);
    zv.box = box;

    out.addEventListener('click', function () { zvStep(1 / 1.25); });
    inn.addEventListener('click', function () { zvStep(1.25); });
    pct.addEventListener('click', zvFit);
    one.addEventListener('click', function () { zvSet(1); });
    x.addEventListener('click', function () { zvClose(); });
    fs.addEventListener('click', zvScreen);
    fs.hidden = !box.requestFullscreen;
    document.addEventListener('fullscreenchange', function () {
      fs.textContent = document.fullscreenElement === box ? 'Leave whole screen' : 'Whole screen';
      setTimeout(zvResize, 60);
    });
    box.addEventListener('keydown', zvKeys);
    stage.addEventListener('wheel', zvWheel, { passive: false });
    stage.addEventListener('pointerdown', zvDown);
    stage.addEventListener('pointermove', zvMove);
    stage.addEventListener('pointerup', zvUp);
    stage.addEventListener('pointercancel', zvUp);
    stage.addEventListener('dblclick', zvDouble);
    window.addEventListener('resize', zvResize);
    return box;
  }

  /* KIND: 'image' or 'page'. URL: a file the drafts window or the post preview already shows. */
  function zvOpen(kind, url, name) {
    if (!url) return;
    var box = zvBuild();
    var stage = $('#zvStage');
    var a = document.activeElement;
    zv.opener = a && a !== document.body ? a : null;
    zv.open = true;
    zv.kind = kind;
    zv.pts = {};
    zv.drag = null;
    stage.textContent = '';
    box.classList.toggle('page', kind === 'page');
    $('#zvTitle').textContent = name || '';
    $('#zvOne').hidden = kind === 'page';
    if (kind === 'page') {
      var fr = el('iframe', 'zv-page');
      fr.id = 'zvFrame';
      fr.title = name || 'Page';
      fr.src = url;
      stage.appendChild(fr);
      $('#zvHint').textContent = '+ and − zoom the page. Scroll inside it to move around. Esc closes.';
      box.hidden = false;
      zv.s = 1;
      zvPage();
    } else {
      var img = el('img', 'zv-img');
      img.id = 'zvImg';
      img.alt = name || '';
      img.draggable = false;
      $('#zvHint').textContent = 'Scroll or pinch to zoom. Drag to move around. Double click to zoom in or fit. Esc closes.';
      box.hidden = false;
      img.addEventListener('load', function () {
        if (!zv.open || $('#zvImg') !== img) return;
        zv.nw = img.naturalWidth || 1;
        zv.nh = img.naturalHeight || 1;
        zvFit();
      });
      img.src = url;
      stage.appendChild(img);
    }
    var c = $('#zvClose');
    if (c && c.focus) c.focus();
  }

  /* Returns true when it closed something, so Esc stops here. */
  function zvClose() {
    if (!zv.open) return false;
    zv.open = false;
    if (document.fullscreenElement === zv.box && document.exitFullscreen) {
      try { document.exitFullscreen().catch(function () {}); } catch (e) { /* already out */ }
    }
    zv.box.hidden = true;
    $('#zvStage').textContent = '';
    var back = zv.opener;
    zv.opener = null;
    if (back && back.isConnected && back.focus) { try { back.focus(); } catch (e) { /* gone */ } }
    return true;
  }

  function zvScreen() {
    var box = zv.box;
    if (document.fullscreenElement === box) {
      try { document.exitFullscreen().catch(function () {}); } catch (e) { /* already out */ }
      return;
    }
    try {
      box.requestFullscreen().then(null, function () {
        $('#zvHint').textContent = 'This window cannot take the whole screen here. It already fills the window.';
      });
    } catch (e) { /* not allowed here */ }
  }

  function zvRect() { return $('#zvStage').getBoundingClientRect(); }

  function zvLabel() {
    var p = $('#zvPct');
    if (p) p.textContent = Math.round(zv.s * 100) + '%';
  }

  function zvPage() {
    var fr = $('#zvFrame');
    if (!fr) return;
    var r = zvRect();
    fr.style.width = (r.width / zv.s) + 'px';
    fr.style.height = (r.height / zv.s) + 'px';
    fr.style.transform = 'scale(' + zv.s + ')';
    zvLabel();
  }

  function zvClamp() {
    var r = zvRect(), w = zv.nw * zv.s, h = zv.nh * zv.s;
    zv.x = w <= r.width ? (r.width - w) / 2 : Math.min(0, Math.max(r.width - w, zv.x));
    zv.y = h <= r.height ? (r.height - h) / 2 : Math.min(0, Math.max(r.height - h, zv.y));
  }

  function zvApply() {
    var img = $('#zvImg');
    if (!img) return;
    zvClamp();
    img.style.width = zv.nw + 'px';
    img.style.height = zv.nh + 'px';
    img.style.transform = 'translate(' + zv.x + 'px,' + zv.y + 'px) scale(' + zv.s + ')';
    zvLabel();
  }

  function zvFitScale() {
    var r = zvRect();
    return Math.min(r.width / zv.nw, r.height / zv.nh);
  }

  function zvFit() {
    if (zv.kind === 'page') { zv.s = 1; zvPage(); return; }
    if (!zv.nw) return;
    zv.s = zvFitScale();
    zv.fitted = true;
    zvApply();
  }

  /* Zoom to NS around the point CX, CY inside the stage (its middle when left out). */
  function zvZoom(ns, cx, cy) {
    ns = Math.max(ZV_MIN, Math.min(ZV_MAX, ns));
    if (zv.kind === 'page') { zv.s = Math.max(0.25, Math.min(4, ns)); zvPage(); return; }
    if (!zv.nw) return;
    var r = zvRect();
    if (cx === undefined) { cx = r.width / 2; cy = r.height / 2; }
    zv.x = cx - (cx - zv.x) * (ns / zv.s);
    zv.y = cy - (cy - zv.y) * (ns / zv.s);
    zv.s = ns;
    zv.fitted = false;
    zvApply();
  }

  function zvStep(f) { zvZoom(zv.s * f); }
  function zvSet(s) { zvZoom(s); }

  function zvResize() {
    if (!zv.open) return;
    if (zv.kind === 'page') zvPage();
    else if (zv.fitted) zvFit();
    else zvApply();
  }

  function zvKeys(e) {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); zvClose(); return; }
    if (e.key === '+' || e.key === '=') { e.preventDefault(); zvStep(1.25); return; }
    if (e.key === '-' || e.key === '_') { e.preventDefault(); zvStep(1 / 1.25); return; }
    if (e.key === '0') { e.preventDefault(); zvFit(); return; }
    if (e.key === 'Tab') {
      var list = $$('#zv button').filter(function (n) { return !n.hidden; });
      var first = list[0], last = list[list.length - 1], at = document.activeElement;
      if (e.shiftKey && at === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && at === last) { e.preventDefault(); first.focus(); }
    }
  }

  function zvWheel(e) {
    if (zv.kind !== 'image') return;
    e.preventDefault();
    var r = zvRect();
    var f = Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0025));
    zvZoom(zv.s * f, e.clientX - r.left, e.clientY - r.top);
  }

  function zvDown(e) {
    if (zv.kind !== 'image') return;
    zv.pts[e.pointerId] = { x: e.clientX, y: e.clientY };
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch (x) { /* fine */ }
    e.currentTarget.classList.add('grab');
  }

  function zvMove(e) {
    var p = zv.pts[e.pointerId];
    if (!p) return;
    var ids = Object.keys(zv.pts);
    if (ids.length === 2) {
      var o = zv.pts[ids[0] == e.pointerId ? ids[1] : ids[0]];
      var d0 = Math.hypot(p.x - o.x, p.y - o.y);
      var d1 = Math.hypot(e.clientX - o.x, e.clientY - o.y);
      var r = zvRect();
      if (d0 > 0) zvZoom(zv.s * d1 / d0, (e.clientX + o.x) / 2 - r.left, (e.clientY + o.y) / 2 - r.top);
    } else {
      zv.x += e.clientX - p.x;
      zv.y += e.clientY - p.y;
      zvApply();
    }
    p.x = e.clientX;
    p.y = e.clientY;
  }

  function zvUp(e) {
    delete zv.pts[e.pointerId];
    if (!Object.keys(zv.pts).length) e.currentTarget.classList.remove('grab');
  }

  function zvDouble(e) {
    if (zv.kind !== 'image' || !zv.nw) return;
    var fit = zvFitScale();
    if (zv.s > fit * 1.05) { zvFit(); return; }
    var r = zvRect();
    zvZoom(Math.max(fit * 2.5, 1), e.clientX - r.left, e.clientY - r.top);
  }

  /* drafts-modal 2026-12-09: one modal per project for every kind. Email and text drafts
     show their live preview (send-email, draft-text) and, once it has stopped, the draft read only.
     Clicking outside and Esc do nothing; – and ✕ put it away as a chip on that project's page,
     remembered per project in this browser. */
  var DR_LIVE = { email: true, text: true };
  var DR_PREVIEW = /^http:\/\/127\.0\.0\.1:[0-9]{2,5}\/$/;
  /* a page draft's own address (drafts-window-all-assets 2026-12-28): no query, no # */
  var DR_PAGE = /^http:\/\/127\.0\.0\.1:[0-9]{2,5}\/[A-Za-z0-9._~!$&()*+,;=:@%\/-]{0,400}$/;
  if (!ICONS.play) ICONS.play = '<path d="M8 5v14l11-7z"/>';
  var DR_STATUS = { draft: 'Draft', approved: 'Approved', 'not-approved': 'Not approved', 'not-picked': 'Not picked',
    done: 'Done', sent: 'Sent' };

  function drOk(d) {
    var base = pvHere() + 'draft/';
    return d && typeof d.project === 'string' && typeof d.id === 'string' && DR_KIND[d.kind] &&
      typeof d.title === 'string' && Array.isArray(d.files) && DR_STATUS[d.status] &&
      d.files.every(function (f) { return f && (f.url === null || (typeof f.url === 'string' && f.url.indexOf(base) === 0)); }) &&
      (!DR_LIVE[d.kind] || (typeof d.preview === 'string' && DR_PREVIEW.test(d.preview) &&
        typeof d.alive === 'string' && d.alive.indexOf(base) === 0)) &&
      (d.kind !== 'page' || !d.preview || (typeof d.preview === 'string' && DR_PAGE.test(d.preview) &&
        typeof d.alive === 'string' && d.alive.indexOf(base) === 0)) &&
      (d.session === undefined || d.session === null || typeof d.session === 'string');
  }

  /* The per-project state: { "<project>": { id: "<draft id>", min: true|false } }. */
  function drStoreKey() { return 'merlin-home-drafts|' + pvHere(); }
  function drState() {
    try {
      var o = JSON.parse(window.localStorage.getItem(drStoreKey()) || '{}');
      return o && typeof o === 'object' && !Array.isArray(o) ? o : {};
    } catch (e) { return {}; }
  }
  function drSave(project, v) {
    var o = drState();
    if (v) o[project] = v; else delete o[project];
    try { window.localStorage.setItem(drStoreKey(), JSON.stringify(o)); } catch (e) { /* private mode: no memory */ }
  }
  function drWaiting(project) {
    return dr.list.filter(function (x) { return x.status === 'draft' && x.project === project; });
  }
  /* The waiting drafts that open over the same page as D: its project and its client. */
  function drSameAs(d) {
    return drWaiting(d.project).filter(function (x) { return (x.client || '') === (d.client || ''); });
  }

  function drWhoOf(d) { return d.client || shownFor(d.project); }

  function drWhen(s) {
    var t = Date.parse(s || '');
    if (!isFinite(t)) return '';
    var d = new Date(t), now = new Date();
    var hm = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    if (d.toDateString() === now.toDateString()) return 'Today ' + hm;
    var y = new Date(now.getTime() - 864e5);
    if (d.toDateString() === y.toDateString()) return 'Yesterday ' + hm;
    return MONTHS[d.getMonth()].slice(0, 3) + ' ' + d.getDate() + ', ' + hm;
  }

  function drLoad() {
    var seq = ++dr.seq;
    return fetchFor(pvHere() + 'drafts.json', PV_TIMEOUT, function (r) { return r.ok && r.status === 200 ? r.json() : null; })
      .then(function (doc) { return doc; }, function () { return null; })
      .then(function (doc) {
        if (seq !== dr.seq) return null;
        dr.list = doc && Array.isArray(doc.drafts) ? doc.drafts.filter(drOk) : [];
        dr.failed = !doc;
        return dr.list;
      });
  }

  function drFind(project, id) {
    for (var i = 0; i < dr.list.length; i++) if (dr.list[i].project === project && dr.list[i].id === id) return dr.list[i];
    return null;
  }

  function drBuild() {
    if (dr.box) return dr.box;
    var box = el('div', 'pv dw');
    box.id = 'dw';
    box.hidden = true;
    var scrim = el('div', 'pv-scrim');
    var win = el('div', 'pv-win');
    win.setAttribute('role', 'dialog');
    win.setAttribute('aria-modal', 'true');
    win.setAttribute('aria-labelledby', 'dwTitle');
    var kick = el('div', 'pv-kick');
    kick.id = 'dwKick';
    var title = el('div', 'pv-title');
    title.id = 'dwTitle';
    var head = add(el('div', 'pv-head'), kick, title);
    var tag = el('span', 'pv-tag dwtag');
    tag.id = 'dwTag';
    var cnt = el('span', 'dwcount');
    cnt.id = 'dwCount';
    var prev = pvBtn('pv-ic', 'Previous draft', '‹');
    prev.id = 'dwPrev';
    var next = pvBtn('pv-ic', 'Next draft', '›');
    next.id = 'dwNext';
    var done = pvBtn('dwdone', 'Done: take this draft off the waiting list', '');
    done.appendChild(add(el('span', null, 'Done'), el('span', 'dwlong', ' · take off the list')));
    done.id = 'dwDone';
    var min = pvBtn('pv-ic', 'Put away', '–');
    min.id = 'dwMin';
    var close = pvBtn('pv-ic', 'Put away', '✕');
    close.id = 'dwClose';
    /* (drafts-done-steady 2026-12-11): the buttons sit in one group pinned right, and Done comes just
       before the fixed-size – and ✕, so a long title or the "2 of 5 waiting" count never moves it. */
    var big = pvBtn('pv-ic', 'Full screen: zoom in and move around', '⤢');
    big.id = 'dwBig';
    var ctl = add(el('div', 'dwctl'), cnt, prev, next, big, done, min, close);
    var top = add(el('div', 'pv-top'), head, tag, ctl);
    var choices = el('div', 'pp-top');   /* a post draft's posts, channels and views (ENG198) */
    choices.id = 'dwTop';
    choices.hidden = true;
    var stage = el('div', 'dwstage');
    stage.id = 'dwStage';
    var info = el('div', 'dwinfo');
    info.id = 'dwInfo';
    var body = add(el('div', 'pv-body dwbody'), stage, info);
    var hint = el('div', 'dwhint');
    hint.id = 'dwHint';
    add(win, top, choices, body, hint);
    add(box, scrim, win);
    document.body.appendChild(box);
    /* clicking outside does nothing: only – and ✕ put the draft away */
    done.addEventListener('click', function () { drDone(); });
    min.addEventListener('click', function () { drMinimize(); });
    close.addEventListener('click', function () { drMinimize(); });
    prev.addEventListener('click', function () { drStep(-1); });
    next.addEventListener('click', function () { drStep(1); });
    big.addEventListener('click', drBig);
    win.addEventListener('keydown', function (e) {
      if (e.target && /^(VIDEO|INPUT|TEXTAREA)$/.test(e.target.tagName)) return;
      if (dr.cur && dr.cur.kind === 'post') { if (dr.pp && dr.pp.key(e)) e.preventDefault(); return; }
      if (e.key === 'ArrowLeft') { e.preventDefault(); drStep(-1); }
      if (e.key === 'ArrowRight') { e.preventDefault(); drStep(1); }
    });
    dr.box = box;
    return box;
  }

  /* zoom-viewer 2026-12-11: the picture or page on show, full screen */
  function drBig() {
    var d = dr.cur, f = d && d.files[dr.n];
    if (d && d.kind === 'post') {
      var s = dr.pp && dr.pp.current();
      if (s && s.url && !s.video) zvOpen('image', s.url, s.name);
      return;
    }
    if (!f || !f.url) return;
    if (d.kind === 'image') zvOpen('image', f.url, d.title);
    else if (d.kind === 'page' && dr.liveUrl) zvOpen('page', dr.liveUrl, d.title);
    else if (d.kind === 'page') {
      var u;
      try { u = withParams(f.url, { 'merlin-home': '1', look: SETTINGS.look }); } catch (x) { u = f.url; }
      zvOpen('page', u, d.title);
    }
  }

  function drPlace() {
    var i = -1;
    for (var j = 0; j < dr.view.length; j++) if (dr.cur && dr.view[j].project === dr.cur.project && dr.view[j].id === dr.cur.id) i = j;
    return i;
  }

  function drStep(d) {
    var t = dr.view[drPlace() + d];
    if (drPlace() >= 0 && t) { dr.n = 0; dr.cur = t; drDrawWin(); }
  }

  function drStepText() {
    var i = drPlace();
    return i >= 0 && dr.view.length > 1 ? (i + 1) + ' of ' + dr.view.length + ' waiting' : '';
  }

  function drInfoBox(k, v) {
    return add(el('div', 'dwbox'), el('div', 'lab', k), el('div', 'dwv', v));
  }

  function drDrawWin() {
    var d = dr.cur, box = drBuild();
    $('#dwKick').textContent = 'Draft for your yes · ' + drWhoOf(d) + ' · ' + DR_KIND[d.kind];
    $('#dwTitle').textContent = d.title;
    var tag = $('#dwTag');
    tag.textContent = DR_STATUS[d.status];
    tag.className = 'pv-tag dwtag ' + d.status;
    $('#dwCount').textContent = drStepText();
    $('#dwPrev').disabled = drPlace() <= 0;
    $('#dwNext').disabled = drPlace() < 0 || drPlace() >= dr.view.length - 1;
    var doneBtn = $('#dwDone');
    doneBtn.hidden = !(ACTIONS.draft_done && d.status === 'draft');
    doneBtn.disabled = !!dr.busy;
    var stage = $('#dwStage');
    dr.pageKey = null;
    dr.liveUrl = null;
    dr.liveTok = null;
    box.classList.toggle('dwpg', d.kind === 'page' || d.kind === 'email');
    box.classList.toggle('dwtx', d.kind === 'text');
    box.classList.toggle('dwlv', !!DR_LIVE[d.kind]);
    box.classList.toggle('dwwide', d.kind === 'page');
    box.classList.toggle('dwpost', d.kind === 'post');
    $('#dwTop').textContent = '';
    $('#dwTop').hidden = d.kind !== 'post';
    drSave(d.project, { id: d.id, min: false });
    drHint(d, false);
    var old = stage.querySelector('video');
    if (old && old.pause) { try { old.pause(); } catch (e) { /* gone */ } }
    if (dr.pp) dr.pp.stop();
    stage.textContent = '';
    if (dr.n >= d.files.length) dr.n = 0;
    if (d.kind === 'post') {
      drPosts(stage, d);
      box.hidden = false;
      box.classList.remove('off');
      setTimeout(function () { if (dr.box && !dr.box.hidden) dr.box.classList.add('on'); }, 10);
      return;
    }
    /* play at once only when a clip was picked or the one before ended; any other redraw opens paused */
    var autoplay = !!dr.autoplay;
    dr.autoplay = false;
    var f = d.files[dr.n];
    $('#dwBig').hidden = !(f && f.url && (d.kind === 'image' || d.kind === 'page'));
    /* the number buttons sit above the picture or video, never under it (ENG198) */
    if (d.files.length > 1) {
      var strip = el('div', 'dwstrip');
      d.files.forEach(function (x, n) {
        var b = pvBtn('dwpick', x.name, String(n + 1));
        b.setAttribute('aria-pressed', n === dr.n ? 'true' : 'false');
        b.addEventListener('click', function () { dr.n = n; dr.autoplay = d.kind === 'video'; drDrawWin(); });
        strip.appendChild(b);
      });
      stage.appendChild(strip);
    }
    if (!f || !f.url) add(stage, add(el('div', 'pv-empty'), el('b', null, 'This file is no longer there'), el('span', null, f ? f.name : '')));
    else if (DR_LIVE[d.kind]) drLive(stage, d, f);
    else if (d.kind === 'page' && d.preview) drLivePage(stage, d, f);
    else if (d.kind === 'page') stage.appendChild(drFilePage(d, f));
    else if (d.kind === 'video') {
      var v = el('video', 'dwmedia');
      v.controls = true;
      v.preload = 'metadata';
      v.setAttribute('playsinline', '');
      v.src = f.url;
      stage.appendChild(v);
      /* clip-autoplay 2026-12-11: a clip that ends opens the next one and plays it, to the last */
      v.addEventListener('ended', function () {
        if (dr.cur !== d || !v.isConnected || dr.n >= d.files.length - 1) return;
        dr.n++;
        dr.autoplay = true;
        drDrawWin();
      });
      if (autoplay) {
        var p = v.play();
        if (p && p.catch) p.catch(function () { /* the browser refused sound; the play button still works */ });
      }
    } else {
      var im = el('img', 'dwmedia zoomable');
      im.alt = d.title;
      im.title = 'Click for full screen';
      im.src = f.url;
      im.addEventListener('click', drBig);
      stage.appendChild(im);
    }
    var info = $('#dwInfo');
    info.textContent = '';
    if (d.kind === 'page') { if (d.note) info.appendChild(drInfoBox('Note', d.note)); }
    else add(info, drInfoBox('For', drWhoOf(d) + (d.client && d.client !== d.project ? ' (' + shownFor(d.project) + ')' : '')),
      d.session ? drInfoBox('Answer in', d.session) : null,
      drInfoBox('Made', drWhen(d.made) || '—'),
      drInfoBox(d.files.length > 1 ? 'Files' : 'File', d.files.map(function (x) { return x.name; }).join(', ')),
      d.note ? drInfoBox('Note', d.note) : null);
    box.hidden = false;
    box.classList.remove('off');
    setTimeout(function () { if (dr.box && !dr.box.hidden) dr.box.classList.add('on'); }, 10);
  }

  /* The footer: where to answer, and what the window does. EDITABLE once a live preview answers. */
  function drHint(d, editable) {
    var hint = $('#dwHint');
    hint.textContent = '';
    add(hint, 'To approve it or ask for changes, answer in ', el('b', null, d.session ? d.session : 'the chat'),
      '. ' + (editable ? 'Click any text to change it; it saves as you go. ' : '') +
      (dr.view.length > 1 ? '‹ › move to the next draft. ' : '') + '– puts it away.' +
      (ACTIONS.draft_done && d.status === 'draft' ? ' “Done · take off the list” closes it once its work is finished.' : ''));
  }

  /* Done: the draft on screen leaves the waiting list. The next waiting draft of the same page
     opens in its place, or the window closes when none is left. */
  function drDone() {
    var d = dr.cur, b = $('#dwDone');
    if (!d || d.status !== 'draft' || !ACTIONS.draft_done || dr.busy) return;
    var at = drPlace();
    dr.busy = true;
    if (b) b.disabled = true;
    pvPost('draft_done', { project: d.project, draft: d.id }, '').then(function (r) {
      dr.busy = false;
      if (b) b.disabled = false;
      var ok = r.status === 200 && r.doc && r.doc.ok;
      if (!ok && r.status !== 409) {
        toast((r.doc && r.doc.reason) || FAILED);
        return;
      }
      toast(ok ? 'Taken off the list.' : 'That draft was already off the list.');
      drLoad().then(function () {
        if (dr.cur !== d) return;
        var left = drSameAs(d);
        if (!left.length) {
          drSave(d.project, drWaiting(d.project).length ? { id: drWaiting(d.project)[0].id, min: true } : null);
          drCloseWin();
          drChip();
          return;
        }
        dr.view = left;
        dr.n = 0;
        dr.cur = left[Math.min(Math.max(at, 0), left.length - 1)];
        drDrawWin();
      });
    });
  }

  /* ---------- a post draft (ENG198): several real posts, each with its Instagram, Facebook or
     LinkedIn version, in the preview the calendar's window uses. Its words are read only here: they
     change in the calendar's window or in the chat. */
  function drPosts(stage, d) {
    var pick = el('div', 'pp-pick'), tools = el('div', 'pp-tools'), sw = el('div', 'pp-sw'), st = el('div', 'pp-stage'), key = el('div', 'pp-keybox');
    pick.id = 'dwPick';
    tools.id = 'dwTools';
    sw.id = 'dwSw';
    st.id = 'dwShot';
    key.id = 'dwKey';
    var words = el('div', 'pp-words');
    words.id = 'dwWords';
    add($('#dwTop'), pick, tools);
    add(stage, sw, st);
    var info = $('#dwInfo');
    info.textContent = '';
    add(info, key, words, d.note ? drInfoBox('Note', d.note) : null,
      d.session ? drInfoBox('Answer in', d.session) : null,
      drInfoBox('Made', drWhen(d.made) || '—'));
    if (dr.pp) ss.views = ss.views.filter(function (v) { return v !== dr.pp; });
    dr.pp = ppCreate({ id: 'dp', tools: tools, sw: sw, stage: st, key: key,
      calendar: function () { return drCalendar(d); },
      openCalendar: function () { var c = drCalendar(d); if (c.on) calOpen(c.go, drCard()); } });
    $('#dwBig').hidden = true;
    var same = dr.posts && dr.posts.of === d;
    if (!same) { dr.posts = null; dr.at = 0; dr.plat = null; dr.surf = null; }
    drPostDraw(d);
    var tok = dr.liveTok = {};
    fetchFor(d.files[0].url, PV_TIMEOUT, function (r) { return r.ok && r.status === 200 ? r.json() : null; })
      .then(function (doc) { return doc; }, function () { return null; })
      .then(function (doc) {
        if (dr.cur !== d || dr.liveTok !== tok) return;
        var list = doc && Array.isArray(doc.posts) ? doc.posts.filter(function (p) { return p && Array.isArray(p.versions); }) : [];
        dr.posts = { of: d, failed: !doc, list: list };
        drPostDraw(d);
      });
  }

  function drVersion() {
    var p = dr.posts && dr.posts.list[dr.at];
    if (!p) return null;
    return p.versions.filter(function (v) { return v.plat === dr.plat; })[0] || p.versions[0] || null;
  }
  function drCard() {
    var v = drVersion();
    return v && typeof v.card === 'string' && CARD_KEY.test(v.card) ? v.card : null;
  }
  function drMediaUrl(d, m) {
    var want = pvHere() + 'draft/' + encodeURIComponent(d.project) + '/' + d.id + '/media/';
    return m && typeof m.url === 'string' && m.url.indexOf(want) === 0 && /^[0-9]{1,3}\/[0-9]{1,3}$/.test(m.url.slice(want.length)) ? m.url : null;
  }

  function drPostDraw(d) {
    var list = dr.posts ? dr.posts.list : [], v = drVersion(), pick = $('#dwPick');
    pick.textContent = '';
    if (list.length > 1) {
      var tabs = el('span', 'pv-seg pp-posts');
      tabs.setAttribute('role', 'group');
      tabs.setAttribute('aria-label', 'Post');
      list.forEach(function (p, i) {
        var b = pvBtn(null, null, pvText(p.label, 40) || 'Post ' + (i + 1));
        b.setAttribute('aria-pressed', i === dr.at ? 'true' : 'false');
        b.dataset.post = String(i);
        b.addEventListener('click', function () { dr.at = i; dr.surf = null; drPostDraw(d); });
        tabs.appendChild(b);
      });
      pick.appendChild(tabs);
    }
    var here = list[dr.at];
    if (here && here.versions.some(function (x) { return PV_PLATS[x.plat]; })) {
      var chan = el('span', 'pv-seg');
      chan.setAttribute('role', 'group');
      chan.setAttribute('aria-label', 'Channel');
      here.versions.forEach(function (x) {
        if (!PV_PLATS[x.plat]) return;
        var b = pvBtn(null, null, PV_PLATS[x.plat].label);
        b.setAttribute('aria-pressed', x === v ? 'true' : 'false');
        b.dataset.plat = x.plat;
        b.addEventListener('click', function () { dr.plat = x.plat; dr.surf = null; drPostDraw(d); });
        chan.appendChild(b);
      });
      pick.appendChild(chan);
    }
    var good = v && PV_PLATS[v.plat];
    var surf = good ? (dr.surf || (PV_SURFS[v.surf] ? v.surf : PV_PLATS[v.plat].surfs[0])) : 'feed45';
    if (good) {
      var seg = el('span', 'pv-seg');
      seg.setAttribute('role', 'group');
      seg.setAttribute('aria-label', 'How it shows');
      ppSurfs(seg, v.plat, surf, v.media);
      seg.addEventListener('click', function (e) {
        var b = e.target.closest('button');
        if (b && b.dataset.v) { dr.surf = b.dataset.v; drPostDraw(d); }
      });
      pick.appendChild(seg);
    }
    pick.hidden = !pick.childNodes.length;
    var media = good && Array.isArray(v.media) ? v.media.map(function (m) {
      return { url: drMediaUrl(d, m), video: !!(m && m.video), name: pvText(m && m.name, 200) };
    }) : [];
    var note = !dr.posts ? { head: 'Opening the post…' }
      : dr.posts.failed || !list.length ? { head: 'This draft could not be read.', line: 'Ask Claude to open it again.' }
        : !good ? { head: 'This post could not be read.', line: v ? pvText(v.problem, 400) : null }
          : !media.length ? { head: 'No picture or video yet', line: pvText(v.problem, 400) } : null;
    var text = good && typeof v.text === 'string' ? v.text : '';
    dr.pp.draw({ id: d.id + '|' + dr.at + '|' + (v ? v.id : ''), plat: good ? v.plat : 'instagram', surf: surf, name: ppName(v),
      caption: text, media: media, note: note, quiet: true });
    var cur = dr.pp.current();
    $('#dwBig').hidden = !(cur && cur.url && !cur.video);
    drPostWords(good ? v : null, text);
  }

  function drPostWords(v, text) {
    var box = $('#dwWords');
    box.textContent = '';
    box.hidden = !v;
    if (!v) return;
    var info = PV_PLATS[v.plat], part = window.MoxleyPostView.fold(text, window.MoxleyPostView.LIMIT[v.plat]), n = Array.from(text).length;
    var copy = el('div', 'pp-copy');
    copy.tabIndex = 0;
    copy.appendChild(document.createTextNode(text ? part[0] : 'No words yet.'));
    if (part[1]) add(copy, el('span', 'pp-fold', info.label + ' hides the rest behind “' + (v.plat === 'facebook' ? 'See more' : 'more') + '”'), document.createTextNode(part[1].replace(/^\s+/, '')));
    add(box, el('div', 'pv-kick', info.caption), copy,
      el('div', 'pp-src', n + (n === 1 ? ' character' : ' characters') + (v.when ? ' · ' + pvText(v.when, 80) : '')),
      v.firstComment ? drInfoBox('First comment', pvText(v.firstComment, 3000)) : null,
      v.problem ? el('div', 'pv-lock', pvText(v.problem, 400)) : null);
  }

  /* An email or text draft: its live preview when it answers, else the draft read only. */
  function drLive(stage, d, f) {
    var wait = add(el('div', 'pv-empty'), el('b', null, 'Opening the preview…'));
    var tok = dr.liveTok = {};
    stage.appendChild(wait);
    fetchFor(d.alive, PV_TIMEOUT, function (r) { return r.ok ? r.json() : null; })
      .then(function (j) {
        /* the preview that holds this draft now; it may have moved off the recorded port */
        if (!j || j.alive !== true) return null;
        return typeof j.url === 'string' && DR_PREVIEW.test(j.url) ? j.url : d.preview;
      }, function () { return null; })
      .then(function (alive) {
        if (dr.cur !== d || dr.liveTok !== tok) return;
        wait.remove();
        var fr = el('iframe', 'dwpage dwlive');
        fr.title = d.title;
        /* no sandbox attribute: the Claude browser pane leaves a frame with one blank */
        if (!alive) {
          stage.appendChild(add(el('div', 'dwclosed'), 'Editing is closed. Ask ',
            el('b', null, d.session || 'Claude'), ' to reopen it.'));
          fr.src = f.url;
        } else { fr.src = alive; drHint(d, true); }
        stage.appendChild(fr);
      });
  }

  /* A page draft shown from its file. */
  function drFilePage(d, f) {
    var fr = el('iframe', 'dwpage');
    fr.title = d.title;
    /* no sandbox attribute: the server's page header locks it down, and the Claude browser
       pane leaves a frame with one blank (see openFrame) */
    dr.pageKey = drFrameKey(d);
    try { fr.src = withParams(f.url, { 'merlin-home': '1', look: SETTINGS.look }); } catch (x) { fr.src = 'about:blank'; }
    return fr;
  }

  /* A page draft that loads its own files: the address that serves it, while that still answers
     with the file as it is on disk; else the file by itself, with a line that says so. */
  function drLivePage(stage, d, f) {
    var wait = add(el('div', 'pv-empty'), el('b', null, 'Opening the page…'));
    var tok = dr.liveTok = {};
    stage.appendChild(wait);
    fetchFor(d.alive, PV_TIMEOUT, function (r) { return r.ok ? r.json() : null; })
      .then(function (j) { return !!j && j.alive === true; }, function () { return false; })
      .then(function (alive) {
        if (dr.cur !== d || dr.liveTok !== tok) return;
        wait.remove();
        if (!alive) {
          stage.appendChild(add(el('div', 'dwclosed'), 'Some pictures may be missing. Ask ',
            el('b', null, d.session || 'Claude'), ' to reopen it.'));
          stage.appendChild(drFilePage(d, f));
          return;
        }
        var fr = el('iframe', 'dwpage');
        fr.title = d.title;
        dr.liveUrl = d.preview;
        fr.src = d.preview;
        stage.appendChild(fr);
      });
  }

  /* – and ✕: the draft goes away as a chip on its project's page, and stays there. */
  function drMinimize() {
    if (!dr.cur) return drCloseWin();
    var d = dr.cur;
    drSave(d.project, { id: d.id, min: true });
    drCloseWin();
    drChip();
  }

  /* Leaving the page while a draft is open keeps it as a chip for when the person comes back. */
  function drAway() {
    if (dr.box && !dr.box.hidden && dr.cur) drSave(dr.cur.project, { id: dr.cur.id, min: true });
    drCloseWin(true);
  }

  function drOpenProject(project, id, view) {
    view = view || drWaiting(project);
    if (!view.length) { drSave(project, null); drChip(); return; }
    var d = view[0];
    for (var i = 0; i < view.length; i++) if (view[i].id === id) d = view[i];
    dr.view = drSameAs(d);
    if (dr.view.indexOf(d) < 0) dr.view = [d];
    drOpenWin(d);
    drChip();
  }

  /* The chip shows only on the page a project's drafts open over: the project's own page, or the
     page behind one of its waiting drafts. Never on another project's page. */
  function drChip() {
    var old = $('#dwChip');
    if (old) old.remove();
    var st = drState(), names = Object.keys(st);
    if (!names.length) return;
    var here = location.hash;
    drLoad().then(function (list) {
      if (!list || location.hash !== here) return;
      var o2 = $('#dwChip');
      if (o2) o2.remove();
      for (var i = 0; i < names.length; i++) {
        var name = names[i], s = st[name];
        var waiting = drWaiting(name);
        if (!waiting.length || !s || typeof s !== 'object') { drSave(name, null); continue; }
        if (dr.box && !dr.box.hidden && dr.cur && dr.cur.project === name) continue;
        if (!s.min) drSave(name, { id: s.id, min: true });
        var p = findProject(name);
        var mine = waiting.filter(function (x) { return drBackground(x) === here; });
        if (!mine.length && p && here === '#project/' + encodeURIComponent(p.name)) mine = waiting;
        if (!mine.length) continue;
        var chip = pvBtn('dwchip', 'Show the drafts waiting for your yes', '');
        chip.id = 'dwChip';
        add(chip, el('b', null, mine.length + (mine.length === 1 ? ' draft' : ' drafts') + ' waiting'),
          el('span', null, ' · ' + shownFor(name)), el('span', 'dwchip-up', ' ▲'));
        chip.addEventListener('click', (function (n, id, m) { return function () { drOpenProject(n, id, m); }; })(name, s.id, mine));
        document.body.appendChild(chip);
        return;
      }
    });
  }

  function drOpenWin(d) {
    if (!dr.cur || dr.cur.project !== d.project || dr.cur.id !== d.id) dr.n = 0;
    if (!dr.box || dr.box.hidden) {
      var a = document.activeElement;
      dr.opener = a && a !== document.body ? a : null;
    }
    dr.cur = d;
    drDrawWin();
    var c = $('#dwClose');
    if (c && c.focus) c.focus();
  }

  function drCloseWin(quiet) {
    if (!dr.box || dr.box.hidden) return;
    var v = dr.box.querySelector('video');
    if (v && v.pause) { try { v.pause(); } catch (e) { /* gone */ } }
    dr.box.classList.remove('on');
    dr.box.hidden = true;
    dr.box.classList.remove('dwpg');
    if (dr.pp) { dr.pp.stop(); ss.views = ss.views.filter(function (v) { return v !== dr.pp; }); dr.pp = null; }
    dr.posts = null;
    dr.cur = null;
    dr.pageKey = null;
    dr.liveUrl = null;
    if (quiet) return;
    if (dr.opener && dr.opener.focus) { try { dr.opener.focus(); } catch (e) { /* gone */ } }
  }

  /* The frame key of the page a page draft drafts, so the home carries that page's photos to it. */
  function drFrameKey(d) {
    var aid = d.draft_of || 'marketing';
    if (d.client || d.project) {
      for (var i = 0; i < LINKED.length; i++) if ((d.client && LINKED[i].name === d.client) || (!d.client && LINKED[i].project && LINKED[i].project === d.project)) return 'shared|' + LINKED[i].id + '|' + aid;
    }
    var pg = PAGES[aid];
    if (pg && typeof pg.entry === 'string' && /^[0-9a-f]{12}$/.test(pg.entry)) return 'own|' + pg.entry + '|' + aid;
    return aid + '|own';
  }

  /* drafts-popover 2026-12-09: a draft opens in the popover over the page it belongs to: a
     client's marketing page, the home's own Marketing page (both on their Assets tab, #files), or
     the project's page. The address bar then shows that page; #drafts/... is only the way in. */
  /* A page draft in the popover asks for a photo, as the page it drafts would (section 9). */
  function drFrameMessage(pf, e) {
    if (e.origin !== 'null' || typeof dr.pageKey !== 'string') return;
    var key = dr.pageKey.split('|');
    if (key.length !== 3 || (key[0] !== 'shared' && key[0] !== 'own') || !/^[0-9a-f]{12}$/.test(key[1])) return;
    var d = e.data;
    if (!d || typeof d !== 'object' || d.v !== 1 || d.type !== 'merlin-media') return;
    mediaRequest(pf, key[1], d, dr.pageKey);
  }

  function drBackground(d) {
    /* a folder on no project list has no page of its own */
    if (d && d.listed === false) return '#projects';
    if (d && DR_LIVE[d.kind]) {
      var lp = findProject(d.project);
      return lp ? '#project/' + encodeURIComponent(lp.name) : '#' + homeView();
    }
    /* a client the draft names, or a shared folder tied to the draft's project (drafts-popover-linked 2026-12-09) */
    if (d) {
      for (var i = 0; i < LINKED.length; i++) {
        if ((d.client && LINKED[i].name === d.client) || (!d.client && LINKED[i].project && LINKED[i].project === d.project)) return '#shared/' + encodeURIComponent(LINKED[i].id) + '/' + encodeURIComponent(d.draft_of || 'marketing');
      }
    }
    /* the home's own Marketing page, when the draft belongs to the project that page sits in
       (own_pages.marketing.project) or to a project whose home tab is Marketing */
    var a = addonById('marketing'), p = d ? findProject(d.project) : null;
    var op = DATA.home && DATA.home.own_pages && DATA.home.own_pages.marketing;
    if (a && a.page && p && ((op && op.project === p.id) || p.home_tab === 'marketing')) return '#marketing';
    return p ? '#project/' + encodeURIComponent(p.name) : '#' + homeView();
  }

  function drRoute(parts) {
    closePop();
    if (pv.open) pvClose(true);
    var project = '', id = '';
    try {
      project = parts[1] ? decodeURIComponent(parts[1]) : '';
      id = parts[2] ? decodeURIComponent(parts[2]) : '';
    } catch (e) { project = id = ''; }
    if (!id) {  /* an old #drafts link: there is no drafts page any more */
      history.replaceState(null, '', '#' + homeView());
      return route();
    }
    var want = location.hash;
    drLoad().then(function () {
      if (location.hash !== want) return;  /* moved on while it loaded */
      var d = drFind(project, id);
      dr.wantFiles = !(d && DR_LIVE[d.kind]);
      history.replaceState(null, '', drBackground(d));
      route();
      dr.wantFiles = false;
      if (!d) { toast('That draft is no longer there.'); return; }
      dr.view = drSameAs(d);
      if (dr.view.indexOf(d) < 0) dr.view = [d];
      drOpenWin(d);
    });
  }


  function showView(id) {
    $$('.view').forEach(function (s) { s.classList.toggle('on', s.id === 'v-' + id); });
    if (id !== 'plugin') drawSell(null);  /* the sales card belongs to a locked add-on's page only */
  }

  function light(nav) {
    $$('[data-nav]').forEach(function (a) {
      if (a.dataset.nav === nav) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    });
    $$('[data-shnav]').forEach(function (a) {
      if (a.dataset.shnav === nav) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    });
    var b = $('#sharedBtn');
    if (b) {
      if (String(nav).indexOf('shared/') === 0) b.setAttribute('aria-current', 'page');
      else b.removeAttribute('aria-current');
    }
    fitBar();  /* the page you are on keeps its word in the compact menu, so the width changed */
  }

  function setKind(k) {
    if (k === state.kind) return;
    state.kind = k;
    state.filt = 'all';
    setSeg('segFilter', 'all');
    $('#q').value = '';
  }

  /* A project's own dashboard page, in the home (section 13). */
  function openOwn(id, name) {
    showView('plugin');
    drawBanner({ id: '', samples: [] }, false);
    closeFrame();  /* never the last page under this address while the script runs */
    if (BUILDS[id]) ownBuild(id, name, true);
    else ownFrame(id, name);
  }

  function ownFrame(id, name) {
    openFrame('project|' + id, { name: name, page: DASH[id] }, false, null, true);
    /* once the page has loaded it is told the look again, and which buttons the home takes */
    var f = $('#framewrap iframe');
    if (f && f.addEventListener) f.addEventListener('load', function () { if ($('#framewrap iframe') === f) tellFrame(); });
  }

  /* Its script runs first (section 14). "turn" moves on whenever a frame closes, so an answer that
     comes after the person went elsewhere is dropped. */
  var OWN_WAIT = 8000, OWN_SLOW = 500, OWN_AWAY = 60000;
  var own = { turn: 0, id: null, name: '', yes: false, busy: false, hidden: 0 };

  function ownStop() {
    own.turn++;
    own.id = null;
    own.yes = false;
    own.busy = false;
    ownBar(null);
  }

  function ownAsk(kind, id, params) {
    var timer;
    var gaveUp = new Promise(function (resolve) { timer = setTimeout(function () { resolve(null); }, OWN_WAIT); });
    var sent = postTo(BUILDS[id][kind], params || {}, '').then(function (r) { return r.status === 200 ? r.doc : null; });
    return Promise.race([sent, gaveUp]).then(function (d) {
      clearTimeout(timer);
      return d && typeof d.result === 'string' ? d : { result: 'failed' };
    });
  }

  /* The one bar above the page: the question, or one line. ownBar(null) takes it away. */
  function ownBar(cls) {
    var old = $('#framewrap .dashbar');
    if (old) old.remove();
    if (!cls) return null;
    var wrap = $('#framewrap');
    var bar = el('div', 'prebar dashbar ' + cls);
    wrap.insertBefore(bar, wrap.children[0] || null);
    return bar;
  }

  function ownLine(text) {
    var bar = ownBar('note');
    bar.setAttribute('role', 'status');
    add(bar, el('small', null, text));
  }

  function ownBuild(id, name, first) {
    var turn = own.turn;
    own.busy = true;
    var slow = first ? setTimeout(function () { if (own.turn === turn) ownLine('Refreshing this dashboard.'); }, OWN_SLOW) : null;
    return ownAsk('build', id).then(function (d) {
      clearTimeout(slow);
      if (own.turn !== turn) return;
      if (first || d.result === 'ok') ownFrame(id, name);
      own.id = id;
      own.name = name;
      own.busy = false;
      own.yes = d.result === 'ok' || d.result === 'failed';
      if (d.result === 'needs_allow' && typeof d.script === 'string') ownQuestion(id, name, d.script);
      else if (d.result === 'failed') {
        var from = fmtTime(d.page_time);
        ownLine('Could not refresh.' + (from ? ' This is the page from ' + from + '.' : ''));
        if (d.note) console.warn('The dashboard script did not finish: ' + d.note);  /* for a chat that looks */
      } else ownBar(null);
    });
  }

  function ownQuestion(id, name, script) {
    var turn = own.turn;
    var bar = ownBar('ask');
    bar.setAttribute('role', 'region');
    bar.setAttribute('aria-label', 'Refresh this dashboard');
    var yes = el('button', 'btn', 'Refresh automatically');
    var no = el('button', 'ghost', 'Not now');
    yes.type = no.type = 'button';
    add(bar,
      add(el('div'), el('b', null, 'This dashboard can refresh itself each time you open it.'),
        add(el('small'), 'To do that, Moxley runs ', el('code', null, script), ' on this computer.')),
      yes, no);
    no.addEventListener('click', function () { ownBar(null); });
    yes.addEventListener('click', function () {
      if (yes.disabled) return;
      yes.disabled = no.disabled = true;
      ownAsk('allow', id, { script: script }).then(function (d) {
        if (own.turn !== turn) return;
        if (d.result === 'ok') return ownBuild(id, name, false);
        if (d.result === 'needs_allow' && typeof d.script === 'string') return ownQuestion(id, name, d.script);
        yes.disabled = no.disabled = false;
        toast(FAILED);
      });
    });
  }

  function ownVisible() {
    if (document.visibilityState !== 'visible') { own.hidden = own.hidden || Date.now(); return; }
    var away = own.hidden ? Date.now() - own.hidden : 0;
    own.hidden = 0;
    if (away > OWN_AWAY && own.id && own.yes && !own.busy) ownBuild(own.id, own.name, false);
  }

  function route() {
    if (!HOME) return;
    var raw = (location.hash || '#' + homeView()).slice(1);
    var parts = raw.split('/');
    var v = parts[0];
    if (v === 'jobs') v = 'construction';
    drAway();
    if (v === 'drafts') return drRoute(parts);
    var wantCal = dr.wantCal;   /* one route only: "Open the calendar" in a draft */
    dr.wantCal = false;
    setTimeout(drChip, 0);
    var a = addonById(v);
    $$('[data-home]').forEach(function (h) { h.href = '#' + homeView(); });
    var cp = null;
    if (a && a.card && parts.length > 1) {
      var cid = '';
      try { cid = decodeURIComponent(parts.slice(1).join('/')); } catch (e) { cid = ''; }
      cp = findCardProject(cid);
    }
    var p = null;
    if (v === 'project') {
      var name = '';
      try { name = decodeURIComponent(parts.slice(1).join('/')); } catch (e) { name = ''; }
      p = findProject(name);
      if (!p) v = 'projects';
    }
    var sh = null;
    if (v === 'shared' && parts.length === 3) {
      var mid = '';
      try { mid = decodeURIComponent(parts[2]); } catch (e) { mid = ''; }
      sh = findShared(parts[1], mid);
    }
    if (!a && !sh && ['projects', 'project', 'settings'].indexOf(v) < 0) v = 'projects';
    /* #marketing/post/<card key>: the post window over the Marketing page (section 12) */
    var postKey = a && a.id === 'marketing' && a.page && parts[1] === 'post' && parts.length === 3 &&
      CARD_KEY.test(parts[2]) ? parts[2] : null;
    if (!postKey && pv.open) pvClose(true);
    closePop();
    twClose();
    drawSharedBar(null);

    if (sh) {
      showView('plugin');
      drawBanner({ id: '', samples: [] }, false);
      drawSharedBar(sh);
      openFrame('shared|' + sh.entry.id + '|' + sh.module.id,
        { name: sh.entry.name + ' · ' + sharedLabel(sh.module), page: sh.module.url + (wantCal ? '#calendar' : dr.wantFiles ? '#files' : '') }, false, null, true);
      light('shared/' + sh.entry.id + '/' + sh.module.id);
    } else if (a && a.page) {
      showView('plugin');
      drawBanner(a, false);
      /* A page from a `show: own` entry is keyed by its entry, so the home can carry that
         entry's photos to it (section 9); a page from the business folder has none. */
      var fkey = a.entry ? 'own|' + a.entry + '|' + a.id : a.id + '|own';
      var keep = postKey && state.frameKey === fkey && state.framePage && $('#framewrap iframe');
      /* with a post asked for, the page opens on its calendar (#calendar), unless it is open */
      if (!keep) openFrame(fkey, postKey || wantCal ? pageOnCalendar(a) : (dr.wantFiles ? pageOnFiles(a) : a), false, null, true);
      light(a.id);
      if (postKey) { pvOpen(postKey, false); return; }
    } else if (a) {
      var pre = showsSample(a);
      if (cp && !pre && DASH[cp.id]) {
        openOwn(cp.id, cp.name);
      } else if (cp && !pre && cp.dashboard) {
        showView('plugin');
        drawBanner(a, false);
        openFrame(a.id + '|project|' + cp.id, { name: cp.name, url: cp.dashboard }, false);
      } else if (cp && !pre) {
        closeFrame();
        showView('project');
        drawProject(jobRecord(cp), cp);
      } else if (pre || a.url) {
        var sid = '';
        if (pre && parts.length > 1) {
          try { sid = decodeURIComponent(parts.slice(1).join('/')); } catch (e) { sid = ''; }
        }
        var chosen = pre ? pickSample(a, sid) : null;
        showView('plugin');
        drawBanner(a, pre, chosen);
        openFrame(a.id + '|' + (pre ? 'sample|' + (chosen ? chosen.id : '') : 'page'), a, pre, chosen);
      } else {
        closeFrame();
        setKind('con');
        showView('projects');
        drawProjects();
      }
      light(a.id);
    } else if (p && DASH[p.id]) {
      openOwn(p.id, shownName(p));
      light('projects');
    } else {
      closeFrame();
      if (v === 'projects') { setKind('reg'); showView('projects'); drawProjects(); }
      else if (v === 'project') { showView('project'); drawProject(p); }
      else showView(v);
      light(v === 'project' ? 'projects' : v);
    }
    window.scrollTo(0, 0);
  }

  /* ---------------------------------------------------------------- settings */

  function applyLook(look) {
    SETTINGS.look = look === 'dark' ? 'dark' : 'light';  /* light until the person picks dark (2026-12-11) */
    H.setAttribute('data-mode', SETTINGS.look);
    setSeg('segMode', SETTINGS.look);
    var dark = SETTINGS.look === 'dark';
    $$('.modelabel').forEach(function (e) { e.textContent = dark ? 'Light mode' : 'Dark mode'; });
    $$('.modebtn .sun').forEach(function (s) { s.innerHTML = dark ? ICONS.sun : ICONS.moon; });
  }

  function applyMenu(menu) {
    SETTINGS.menu = menu === 'side' ? 'side' : 'top';
    H.setAttribute('data-layout', SETTINGS.menu);
    setSeg('segLayout', SETTINGS.menu);
  }

  function saveSettings() {
    act('settings', { menu: SETTINGS.menu, look: SETTINGS.look });
  }

  function setLook(look) {
    if (look === SETTINGS.look) return;
    applyLook(look);
    tellFrame();
    saveSettings();
  }

  function setMenu(menu) {
    if (menu === SETTINGS.menu) return;
    applyMenu(menu);
    saveSettings();
  }

  /* ---------------------------------------------------------------- start */

  function staticLinks() {
    $$('[data-hash]').forEach(function (a) { a.href = '#' + a.dataset.hash; });
    $$('[data-home]').forEach(function (a) { a.href = '#projects'; });
    $$('[data-guides]').forEach(function (a) { a.href = GUIDES; });
  }

  function failed() {
    showView('projects');
    $('#heroLine').textContent = 'Could not read your business folder.';
    $('#plead').textContent = 'Ask Claude to open your Moxley home again.';
    $('#plead').hidden = false;
    $('#ptools').hidden = true;
    $('#newproj').hidden = true;
  }

  function start(data) {
    DATA = data || {};
    HOME = DATA.home;
    if (!HOME || typeof HOME !== 'object') { failed(); return; }
    ACTIONS = DATA.actions && typeof DATA.actions === 'object' ? DATA.actions : {};
    PAGES = DATA.addon_pages && typeof DATA.addon_pages === 'object' ? DATA.addon_pages : {};
    DASH = cleanDashboards(DATA.dashboards);
    BUILDS = cleanBuilds(DATA.dashboard_builds);
    LINKED = cleanLinked(DATA.linked);
    var s = DATA.settings || {};
    applyLook(s.look || H.getAttribute('data-mode'));
    applyMenu(s.menu || H.getAttribute('data-layout'));

    var now = new Date();
    $('#dateLine').textContent = DAYS[now.getDay()] + ' · ' + MONTHS[now.getMonth()] + ' ' + now.getDate() + ', ' + now.getFullYear() + ' · ' + ((HOME.business && HOME.business.name) || '');
    drawFoot($('#pfoot'), 'Read from your project folders \u00b7 ' + fmtTime(HOME.generated_at));
    drawMenu();
    drawShared();
    drawSettings();
    route();
  }

  function wire() {
    staticLinks();
    applyLook(H.getAttribute('data-mode'));
    applyMenu(H.getAttribute('data-layout'));
    H.setAttribute('data-rail', window.innerWidth >= 1000 ? 'open' : 'closed');

    window.addEventListener('hashchange', route);
    window.addEventListener('message', onFrameMessage);
    document.addEventListener('visibilitychange', ownVisible);
    ownVisible();  /* a page loaded out of sight counts as away from its start */
    document.addEventListener('fullscreenchange', function () {
      var x = $('#fsExit');
      if (x) x.hidden = !fullscreenNow();
      tellFullscreen();
    });
    if ($('#fsExit')) $('#fsExit').addEventListener('click', leaveFullscreen);
    $('#railToggle').addEventListener('click', function () {
      H.setAttribute('data-rail', H.getAttribute('data-rail') === 'open' ? 'closed' : 'open');
    });
    $$('.modebtn').forEach(function (b) {
      b.addEventListener('click', function () { setLook(SETTINGS.look === 'dark' ? 'light' : 'dark'); });
    });
    $('#segMode').addEventListener('click', function (e) { var b = e.target.closest('button'); if (b) setLook(b.dataset.v); });
    $('#segLayout').addEventListener('click', function (e) { var b = e.target.closest('button'); if (b) setMenu(b.dataset.v); });
    $('#segFilter').addEventListener('click', function (e) {
      var b = e.target.closest('button');
      if (!b) return;
      state.filt = b.dataset.v;
      setSeg('segFilter', state.filt);
      drawProjects();
    });
    $('#q').addEventListener('input', function () { if (HOME) drawProjects(); });
    $('#pfolder').addEventListener('click', function () {
      var id = this.dataset.id;
      if (id) act('open_folder', { id: id });
    });
    if ($('#ptasks')) $('#ptasks').addEventListener('click', function () { if (state.shown) twOpen(state.shown); });
    $('#preGo').addEventListener('click', function () { openAddress(this.dataset.url); });
    $('#sellGo').addEventListener('click', function () { openAddress(this.dataset.url); });
    $('#sellAud').addEventListener('click', function (e) {
      var b = e.target.closest('button');
      if (!b) return;
      sellState.aud = b.dataset.v;
      drawSell(addonById(sellState.addon));
    });
    if ($('#gwTab')) $('#gwTab').addEventListener('click', function () { openAddress(GUIDES); });
    $('#segSample').addEventListener('click', function (e) {
      var b = e.target.closest('button');
      if (b) chooseSample(b.dataset.v);
    });

    var sb = $('#sharedBtn');
    if (sb) sb.addEventListener('click', function (e) { e.stopPropagation(); togglePop(); });
    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape') return;
      if (zvClose()) return;
      if (twClose()) return;
      if (gwClose()) return;
      closePop();
      if (pv.open) pvClose();
      /* Esc leaves an open draft where it is (drafts-modal 2026-12-09) */
    });
    window.addEventListener('resize', function () { if (pv.open) { pv.view.fit(); pvFold(); } if (dr.pp && dr.cur && dr.cur.kind === 'post') dr.pp.fit(); fitBar(); });
    if (typeof ResizeObserver === 'function' && $('.topbar')) new ResizeObserver(fitBar).observe($('.topbar'));
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitBar);

    document.addEventListener('click', function (e) {
      var fa = e.target.closest('[data-fieldapp]');
      if (fa) {
        e.preventDefault();
        closePop();
        act('open_field_app', { e: fa.dataset.fieldapp, n: fa.dataset.n });
        return;
      }
      if (!e.target.closest('#sharedTop')) closePop();
      var g = e.target.closest('[data-guides]');
      if (g) { e.preventDefault(); closePop(); gwOpen(); return; }
      if (e.target.closest('[data-gw-close]')) { e.preventDefault(); gwClose(); return; }
      var c = e.target.closest('[data-copy]');
      if (c) { e.preventDefault(); copyLine(c.dataset.copy); return; }
      var m = e.target.closest('[data-more]');
      if (m) {
        var card = m.closest('.card');
        card.classList.toggle('open');
        m.textContent = card.classList.contains('open') ? 'Show less' : 'Show all';
        return;
      }
      if (e.target.closest('[data-twclose]')) { e.preventDefault(); twClose(); return; }
      var fb = e.target.closest('[data-folder]');
      if (fb) { e.preventDefault(); act('open_folder', { id: fb.dataset.folder }); return; }
      var tb = e.target.closest('[data-tasks]');
      if (tb) {
        e.preventDefault();
        var tp = findProject(tb.dataset.tasks);
        if (tp) twOpen(tp);
        return;
      }
      if (e.target.closest('[data-report]')) { e.preventDefault(); openAddress(REPORT); return; }
      var cb = e.target.closest('[data-claude]');
      if (cb) {
        e.preventDefault();
        act('open_claude', { id: cb.dataset.claude });
        return;
      }
      if (e.target.closest('a,button,input')) return;
      var go = e.target.closest('.card.click[data-go]');
      if (go) location.hash = go.dataset.go;
    });
    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      var go = e.target.closest && e.target.closest('.card.click[data-go]');
      if (go && e.target === go) { e.preventDefault(); location.hash = go.dataset.go; }
    });

    fetch('data.json', { cache: 'no-store', credentials: 'same-origin' })
      .then(function (r) { if (!r.ok) throw new Error('data'); return r.json(); })
      .then(start, failed);
    watchVersion();
  }

  /* New layout notice. The page remembers the shell-version.json hash it loaded with, checks
     it again every 5 minutes and whenever the tab comes back into view, and shows a bar when
     it changes. It never reloads by itself: a click reloads, and the #hash keeps the tab. */
  function watchVersion() {
    var first = null, shown = false, last = 0;
    function check() {
      if (shown) return;
      last = Date.now();
      fetch('shell-version.json', { cache: 'no-store', credentials: 'same-origin' })
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (j) {
          if (!j || typeof j.v !== 'string') return;
          if (first === null) { first = j.v; return; }
          if (j.v !== first) showBar();
        }, function () { /* server restarting or gone: try again next time */ });
    }
    function showBar() {
      shown = true;
      var bar = document.createElement('div');
      bar.className = 'newver';
      bar.setAttribute('role', 'status');
      var msg = document.createElement('span');
      msg.textContent = 'A new version of your Moxley home is ready.';
      var go = document.createElement('button');
      go.className = 'btn';
      go.type = 'button';
      go.textContent = 'Refresh';
      go.addEventListener('click', function () { location.reload(); });
      bar.appendChild(msg);
      bar.appendChild(go);
      document.body.appendChild(bar);
      requestAnimationFrame(function () { bar.classList.add('on'); });
    }
    check();
    setInterval(check, 5 * 60 * 1000);
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'visible' && Date.now() - last > 15000) check();
    });
  }

  wire();
})();
