# Fourier Pictionary

The same steps are in `START HERE.txt`, which is included in the download.

## Importance playback

1. Open the [releases page](https://github.com/HeadlessHoncho/fourier-pictionary/releases).
2. Under Assets, click `ImportancePlayback.zip`. Wait until the download finishes.
3. If the browser warns you about the download, choose Keep.
4. Open your Downloads folder. Right-click `ImportancePlayback.zip`. Click Extract All. Click Extract.
5. In the folder that opens, double-click `RUN ME_THIS_ONE_IGNORE_THE_OTHER_FILES_AND_CLICK_HERE_DAD.html`.
6. Click Play. The picture comes out of the fog. Click Next picture for another one.

The fifty photographs are in `importance/pictures/`. Their licenses and photographers are in `importance/CREDITS.md`. The code is MIT. The photographs keep their own licenses. `mirror.png` is the frame for this page.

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

1. The game starts in Pieces. The picture is broken into gray pieces. That is the start of the round.
2. Click Play. The pieces move back into the picture and the color comes in. It stops when the picture is whole.
3. Click Next for another picture. Click Previous to go back.
4. Click Stop to pause. Click Play to go on from the same place. The space bar does the same thing as Play and Stop.
5. Click Circles, then click Play. The picture grows out of small gray circles, then stays on the screen.
6. Click Drawing, then click Play. A drawing builds up, then stays on the screen.
7. Click Pieces to go back to the broken-up picture.
8. Click Shuffle to change the order of the pictures.
9. Click Pictures. Each picture says On or Off. Click a picture to turn it off or on. Click Pictures again to close the list.
10. While Pieces is selected, Reset puts the pieces back to the start of this round. Reveal shows the finished picture. Those two buttons are hidden in Circles and in Drawing.
11. To add a photo of your own, click Add pictures. Click Choose pictures and pick a photo. Leave both boxes empty. Click Add to the game. Then click Open the game.
12. The box "create fourier sequence?" saves a drawing for the Drawing button. The box "create circle sequence?" saves the growing circles for the Circles button. Check a box when you want that, then click Add to the game. Saving one of those can take a few minutes. With both boxes empty, the photo is used in Pieces.

## Remove it

Click the Start button, type Uninstall Fourier, and click Uninstall Fourier Pictionary. That removes the Start menu shortcuts and the installed copy.

The game plays one pool. Drawing plays a stored sequence when a picture has one: 100 frames kept from a 500-transformation drawing, one frame every quarter second, then it holds. Sixty-seven of those frames come from the first half and thirty-three from the second, spaced logarithmically, and the last frame is always kept. The six included pictures have no stored sequence. They still build each curve live, one transformation every quarter second, up to 90, then hold. Each curve is filled with the average color of the region it encloses, and the line stays dark. The surrounding negative space is left white, and enclosed gaps are not given their own color. Those subject fills fade in on the same curve as Pieces: gray at the first transformation, about 30% saturated halfway, and full color when it holds. The original picture fades in over the drawing on that same curve, and its opacity stops at 10%. Circles plays each superpixel as its own series, with no outline. It opens as a gray circle at 4% of its final radius. Radius and term count follow a log curve on a cubed clock, so the picture stays faint and then arrives, at 48 terms. Color uses the Pieces fade on that same cubed clock, so it stays near gray past halfway and is full on the held frame. Thirty-four frames, one every quarter second, then it holds. Included pictures build that series when they are shown. Pieces starts the picture scrambled, in gray, and puts it back together. Color returns on a logarithmic curve: about 30% saturated halfway home, and full color at the end. A picture added with neither sequence is only in Pieces. Circle patches and drawing curves are built by a Rust engine compiled to WebAssembly. The page inlines that engine, so it still opens as a local file. The game never shows a file name, and it has no transformations control.

Pictures can be turned on or off from Pictures. Previous and Next move through the ones that are on, and wrap around. Play starts the round, and starts it again if it has already finished. Stop pauses. Shuffle reorders the pictures that are on. In Pieces, Reset returns to the scramble from the start of the round, and Reveal shows the picture whole without forgetting that scramble. The space bar starts the round and pauses it, the same as Play and Stop. It does not press whichever button was clicked last. Space is left alone while typing.

`Add.html` adds pictures to the pool. Each one is shown beside a drawing at 500 transformations. Check “create fourier sequence?” to store that sequence. Check “create circle sequence?” to store the circle sequence. Both boxes start clear. A picture left with both clear is only used in Pieces. The sequence frames are PNG for now. Nothing is published.

The included pool has six public-domain pictures, each at 90 transformations. Credits are in `CREDITS.md`. The MIT license covers the code only.

`fourier/fourier_line.py` is the same contour process. It needs Python 3, numpy, and Pillow.
