# Flyline

**Every Porsche 911 since 1963, drawn to scale.** Scroll, and one car turns into the next: eight generations, one roofline.

Designed and developed by **Mohamed Emara**.

**[Open the live demo](https://eng-moemara.github.io/flyline/)**

![Flyline: the original 1963 911 over a film of two classic 911s](docs/hero.jpg)

## Features

- **One car, eight generations.** A single side profile, built from real dimensions, changes shape from the 1963 original to the 992 as you scroll. Length and wheelbase are drawn to scale and labelled like a technical drawing.
- **The page takes the car's colour.** Each generation is shown in a period paint, and the whole interface is tinted from that one colour.
- **Engine-start intro.** A rev counter follows a real 911 GT3 RS recording as the site opens.
- **Compare any two.** Lay two generations over each other and see the differences, calculated by the Python API.
- **The flat-six, running.** An animated engine seen from above, firing in the 911's real order, with an engine-speed control.
- **Build your own.** Choose a generation, paint and wheels, and save it to a garage stored in SQLite.
- **Accessible and light.** Keyboard friendly, respects reduced-motion settings, has a pause button for all motion, and uses no frameworks.

| | |
| --- | --- |
| ![Engine-start intro](docs/intro.jpg) | ![The 992, shown in Python Green](docs/timeline-992.jpg) |
| ![All eight rooflines on the same front axle](docs/all-eight.jpg) | ![Build your own 911](docs/build.jpg) |

## Built with

| Part | Technology |
| --- | --- |
| Page | HTML, CSS (custom properties, `backdrop-filter`, OKLab colour) |
| Drawing and motion | JavaScript modules, SVG, Web Audio, no libraries |
| Server and API | Python 3 standard library (`http.server`, `sqlite3`) |
| Tests | Python `unittest` |
| Editor | Visual Studio Code |

## Run it

The [live demo](https://eng-moemara.github.io/flyline/) needs nothing installed. It runs without the Python server, so saved cars stay in your own browser.

To run it yourself with the Python API, you need Python 3.9 or newer and nothing else.

```powershell
git clone https://github.com/eng-moemara/flyline.git
cd flyline
python python/server.py
```

Then open http://localhost:8911. In Visual Studio Code, `Ctrl+Shift+B` starts the server and `F5` runs it in the debugger.

Run the tests:

```powershell
python -m unittest discover -s python/tests
```

## Project structure

```
html/            index.html
css/             tokens, base, timeline, sections, glass
javascript/      main.js and one module per section
javascript/car/  profiles.js (shapes in mm), draw.js (SVG), rims.js
python/          server.py (web server and API), catalog.py, database.py
python/tests/    API and security tests
data/            generations.json: facts, paints, wheels
media/           background film and engine sound
docs/            screenshots for this page
.github/         workflow that publishes the live demo on every push
```

## API

| Method | Path | Returns |
| --- | --- | --- |
| `GET` | `/api/catalog` | All generations, paints and wheel finishes |
| `GET` | `/api/compare?a=original&b=992` | Measurements of both cars and the differences |
| `GET` | `/api/builds` | Saved cars |
| `POST` | `/api/builds` | Saves a car: `{ "name", "generation", "paint", "wheels" }` |
| `DELETE` | `/api/builds/<id>` | Removes a saved car |

The server only accepts connections from the same computer, checks every request, and serves only the public folders.

## Credits

- **Background film:** [Two Porsche 911 Targa driving as viewed from FPV drone](https://commons.wikimedia.org/wiki/File:Two_Porsche_911_Targa_driving_as_viewed_from_FPV_drone.webm) by SE FPV, [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/). Cut to a 15-second loop and compressed.
- **Engine sound:** [Porsche 911 GT3 RS, engine and exhaust sound](https://commons.wikimedia.org/wiki/File:Porsche_911_GT3_RS_-_engine_and_exhaust_sound_(YouTube_hpwTF8TXcaA).opus) by NEW CARS 2015 Official, [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/). Shortened, with a synthesised starter motor added at the start.
- **Specifications:** [Porsche Newsroom](https://newsroom.porsche.com/en/2019/history/porsche-klassik-911-eight-generations-dna-18914.html), [Ultimate Specs](https://www.ultimatespecs.com/car-specs/Porsche-models/Porsche-911) and [Wikipedia](https://en.wikipedia.org/wiki/Porsche_911). Sources differ by a few millimetres or kilograms in places.
- **Typeface:** [Archivo](https://fonts.google.com/specimen/Archivo) by Omnibus-Type, SIL Open Font License.

## License

The code is released under the [MIT License](LICENSE). The film and sound in `media/` keep their own CC BY 3.0 licenses, listed above.

Flyline is an independent fan project. It is not made, endorsed or sponsored by Porsche AG. Porsche, 911 and Carrera are trademarks of Dr. Ing. h.c. F. Porsche AG. All car drawings are original.
