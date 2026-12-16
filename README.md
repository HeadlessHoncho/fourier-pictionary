# Fourier Pictionary

Open `Play.html` to play. Open `Add.html` to add pictures. They are separate.

The game plays one pool. Drawing plays a stored sequence when a picture has one: 100 frames kept from a 500-transformation drawing, one frame every quarter second, then it holds. Sixty-seven of those frames come from the first half and thirty-three from the second, spaced logarithmically, and the last frame is always kept. The six included pictures have no stored sequence. They still build each curve live, one transformation every quarter second, up to 90, then hold. Each curve is filled with the average color of the region it encloses, and the line stays dark. The surrounding negative space is left white, and enclosed gaps are not given their own color. Those subject fills fade in on the same curve as Pieces: gray at the first transformation, about 30% saturated halfway, and full color when it holds. The original picture fades in over the drawing on that same curve, and its opacity stops at 10%. Pieces starts the picture scrambled, in gray, and puts it back together. Color returns on a logarithmic curve: about 30% saturated halfway home, and full color at the end. A picture added without a sequence is only in Pieces. The game never shows a file name, and it has no transformations control.

Pictures can be turned on or off from Pictures. Previous and Next move through the ones that are on, and wrap around. Play starts the round, and starts it again if it has already finished. Stop pauses. Shuffle reorders the pictures that are on. In Pieces, Reset returns to the scramble from the start of the round, and Reveal shows the picture whole without forgetting that scramble. The space bar starts the round and pauses it, the same as Play and Stop. It does not press whichever button was clicked last. Space is left alone while typing.

`Add.html` adds pictures to the pool. Each one is shown beside a drawing at 500 transformations. Check “create fourier sequence?” to store that sequence. The box starts clear, and a picture left that way is only used in Pieces. The sequence frames are PNG for now. Nothing is published.

The included pool has six public-domain pictures, each at 90 transformations. Credits are in `CREDITS.md`. The MIT license covers the code only.

`fourier/fourier_line.py` is the same contour process. It needs Python 3, numpy, and Pillow.
