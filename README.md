# Fourier Pictionary

The same steps are in `START HERE.txt`, which is included in the download.

## Open it

Double-click `RUN ME_THIS_ONE_IGNORE_THE_OTHER_FILES_AND_CLICK_HERE_DAD.html`. That opens the game. Click Play. The picture comes out of the fog inside the mirror.

Manage images turns each picture on or off, removes one, and sets its answer. Example pictures turns off every picture that came with the game. Add group makes a collection, and each collection can be included or excluded. Add Images, at the bottom right, brings in a picture from this computer. The answer is typed there too. Check “create fourier sequence?” or “create circle sequence?” when you want that animation saved. Reveal shows the picture with the fog gone, and shows the answer.

The fifty photographs are in `importance/pictures/`. Their licenses and photographers are in `importance/CREDITS.md`. The code is MIT. The photographs keep their own licenses. `mirror.png` is the frame.

## Install it

1. Open the [releases page](https://github.com/HeadlessHoncho/fourier-pictionary/releases).
2. Under Assets, click `FourierPictionary-Setup.exe`. Wait until the download finishes.
3. If the browser warns you about the download, choose Keep. That choice is sometimes under the three dots, or under More actions.
4. Open your Downloads folder. Double-click `FourierPictionary-Setup.exe`.
5. If a window says "Windows protected your PC", click More info, then click Run anyway.
6. If Windows asks "Do you want to allow this app to make changes to your device?", click Yes.
7. A window asks "Install Fourier Pictionary?" Click Yes.
8. A window may open and show text. Leave it alone until it closes. If that window says it is installing Microsoft Edge, wait until that finishes.
9. If a window says "Fourier Pictionary is installed.", click OK.
10. The game opens by itself in Microsoft Edge, Chrome, or Firefox.
11. If the game does not open, click the Start button, type Fourier, and click Fourier Pictionary.

## Use the zip file instead

1. On that same releases page, under Assets, click `FourierPictionary-1.0.0.zip`.
2. If the browser warns you about the download, choose Keep.
3. Open your Downloads folder. Right-click `FourierPictionary-1.0.0.zip`. Click Extract All. Click Extract.
4. In the folder that opens, double-click `Play.bat`.
5. If Windows asks whether you want to open the file, click Open.
6. The game opens in the browser.

From a clone of this repository, open `Play.html`. `Add.html` opens the add-pictures page.

The pictures and the compiled engine are inside the setup program and the zip. A browser is enough to play. If Edge, Chrome, and Firefox are all missing, the setup installs Microsoft Edge. Rebuilding the engine needs Rust and the `wasm32-unknown-unknown` target.

## Play

1. The game starts in the mirror. The picture is hidden in fog.
2. Click Play. The important parts come out of the fog first. It stops when the picture is whole.
3. Click Next for another picture. Click Previous to go back.
4. Click Stop to pause. Click Play to go on from the same place. The space bar does the same thing as Play and Stop.
5. Click Step forward or Step back to move one clear step. The buttons are a column on the brick to the right of the mirror.
6. Click Reveal. The fog goes away. When the picture has a name, it is scorched into the tapestry, bent along the sag and the wrinkles.
7. Click Shuffle to change the order of the pictures.
8. Click Manage images. Each picture has On, Off, Remove, and a box for the answer. Example pictures turns off every picture that came with the game. Add group makes a collection. A collection button says Include or Exclude. Check a collection on a picture to put that picture in it.
9. To add a photo of your own, click Add Images. Click Choose pictures and pick a photo. Type an answer if you want one. Leave both sequence boxes empty. Click Add to the game. Then click Open the game.
10. The box "create fourier sequence?" saves a drawing sequence. The box "create circle sequence?" saves a circle sequence. Check a box when you want that, then click Add to the game. Saving one of those can take a few minutes. With both boxes empty, the photo is used in the mirror.
11. Click Autoscale to fit a wide picture entirely inside the oval. Click Graphics to hide or show the mirror and the banner.

## Remove it

Click the Start button, type Uninstall Fourier, and click Uninstall Fourier Pictionary. That removes the Start menu shortcuts and the installed copy.

The game plays in the mirror. Play walks the picture out of the fog, about forty seconds, then holds. Step back and Step forward land on the next fully clear step. Reveal shows the picture with the fog gone, and shows the answer when one is set. The game never shows a file name.

Pictures can be turned on or off from Manage images. Previous and Next move through the ones that are on, and wrap around. Play starts the round, and starts it again if it has already finished. Stop pauses. Shuffle reorders the pictures that are on. The space bar starts the round and pauses it, the same as Play and Stop. It does not press whichever button was clicked last. Space is left alone while typing.

`Add.html` adds pictures to the pool. Each one is shown beside a drawing at 500 transformations. Check “create fourier sequence?” to store that sequence. Check “create circle sequence?” to store the circle sequence. Both boxes start clear. A picture left with both clear is used in the mirror. The sequence frames are PNG for now. Nothing is published.

The included pool has six public-domain pictures, each at 90 transformations. Credits are in `CREDITS.md`. The MIT license covers the code only.

`fourier/fourier_line.py` is the same contour process. It needs Python 3, numpy, and Pillow.
