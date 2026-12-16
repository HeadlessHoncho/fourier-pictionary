# Fourier Pictionary

Open `Play.html`. Each picture starts scrambled. Play puts it back together, and the page never shows its name.

`Build.html` replaces `resources/pack.js` from a folder or a set of pictures. Save that file beside `Play.html`, then refresh the player.

Previous and Next move through the pack. Play starts the restore, and starts a new scramble if the picture is already whole. Stop pauses. Reset returns to the scramble from the start of the round. Reveal shows the picture whole, and Reset still remembers the scramble. Shuffle reorders the pack. The space bar starts and stops, except while typing in a text field.

The included pack has six public-domain pictures. Credits are in `CREDITS.md`. The MIT license covers the code only.

`Animate.html` draws the same pictures as closed curves, one Fourier series each. Choose how many transformations to keep. Play steps from one transformation up to that number and holds the last frame. It can use the included pictures or a folder of your own.

`fourier/fourier_line.py` is the same contour process. It needs Python 3, numpy, and Pillow.
