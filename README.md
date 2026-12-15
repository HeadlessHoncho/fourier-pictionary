# Fourier Pictionary

Open `Play.html`. Each picture starts scrambled. Play puts it back together, and the page never shows its name.

`Build.html` replaces `resources/pack.js` from a folder or a set of pictures. Save that file beside `Play.html`, then refresh the player.

Previous and Next move through the pack. Play starts the restore, and starts a new scramble if the picture is already whole. Stop pauses. Reset returns to the scramble from the start of the round. Reveal shows the picture whole, and Reset still remembers the scramble. Shuffle reorders the pack. The space bar starts and stops, except while typing in a text field.

The included pack has six public-domain pictures. Credits are in `CREDITS.md`. The MIT license covers the code only.

`fourier/fourier_line.py` turns an image into closed curves and a Fourier series. The player does not use it yet. It needs Python 3, numpy, and Pillow.
