# Tetris for browser

Open **index.html** in a modern browser and choose **Start game**. Play offline with no installation, server, or build step. Keep the HTML, CSS, and JavaScript files together.

| Action | Key |
| --- | --- |
| Move | Left or Right |
| Rotate clockwise | Up or X |
| Rotate counterclockwise | Z |
| Soft drop | Down |
| Hard drop | Space |
| Hold or swap | C |
| Pause or resume | P, Escape, or Enter |
| Start or play again | Enter |
| Toggle sound | M |

On a phone or narrow screen, use the buttons below the board. Switching tabs or windows pauses play.

- **Waterdrop** settles in the lowest gap below it in the same column and turns white.
- **Blast** removes itself and the settled cells sharing an edge with it. It makes a sharp drop sound and a burst when it detonates.
- Each special appears once every 16 pieces on average. You can hold or swap either special like a regular piece.
- Gravity starts at 425 ms per cell and speeds up with every cleared line to a minimum interval of 30 ms. The level and line-clear scoring multiplier advance every ten lines.

The browser can save the sound setting when local storage is available.
