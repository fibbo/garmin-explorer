import "@fontsource-variable/geist";
import "@fontsource-variable/geist-mono";
import "leaflet/dist/leaflet.css";
import "uplot/dist/uPlot.min.css";
import "./themes.css";
import "./app.css";
import { mount } from "svelte";
import App from "./App.svelte";

mount(App, { target: document.body });
