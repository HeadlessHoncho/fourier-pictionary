# Fourier Pictionary

Open `Play.html` to play. Open `Add.html` to add pictures. They are separate.

The game plays one pool. Drawing builds each picture from its Fourier curves, up to the number of transformations chosen when that picture was added, then holds. Pieces starts the picture scrambled and puts it back together. The game never shows a file name, and it has no transformations control.

Pictures can be turned on or off from Pictures. Previous and Next move through the ones that are on, and wrap around. Play starts the round, and starts it again if it has already finished. Stop pauses. Shuffle reorders the pictures that are on. In Pieces, Reset returns to the scramble from the start of the round, and Reveal shows the picture whole without forgetting that scramble. The space bar starts and stops, except while typing or while a button is focused.

`Add.html` adds pictures to the pool and sets how many transformations each new picture uses. The first time, choose the folder that contains `Play.html`. Then refresh the game. Those pictures are stored in `resources/added.js` on this computer and are not part of the published project.

The included pool has six public-domain pictures, each at 90 transformations. Credits are in `CREDITS.md`. The MIT license covers the code only.

`fourier/fourier_line.py` is the same contour process. It needs Python 3, numpy, and Pillow.
