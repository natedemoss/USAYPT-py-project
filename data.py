import os
import csv
import re
from typing import List, Tuple, Dict

import matplotlib.pyplot as plt
from matplotlib.animation import FuncAnimation

try:
	import tkinter as tk
	from tkinter import filedialog, simpledialog
except Exception:  # noqa: BLE001
	tk = None  # type: ignore[assignment]
	filedialog = None  # type: ignore[assignment]
	simpledialog = None  # type: ignore[assignment]


# Predefined mapping from color names to wavelengths (nm), based on your setup.
COLOR_WAVELENGTHS: Dict[str, float] = {
	"red": 800.0,
	"green": 525.0,
	"teal": 500.0,
	"blue": 450.0,
	"pink": 425.0,
	"yellow": 350.0,
}


# Cache is scoped per-file/per-column so we never auto-fill other files.
# (User requested prompting for every illumination column in each CSV.)
_HEADER_WAVELENGTH_CACHE: Dict[str, float] = {}


def _parse_wavelengths_from_headers(headers: List[str], file_path: str | None = None) -> List[float]:
	"""Extract numeric wavelength values (e.g. 450, 550.5) from column headers.

	Assumes headers[0] is time, and headers[1:] are filters with names like
	'450', '450nm', 'Filter_550nm', '550 nm', etc.
	"""

	wavelengths: List[float] = []
	number_pattern = re.compile(r"[-+]?(?:\d*\.\d+|\d+)")

	for column_index, h in enumerate(headers[1:], start=1):
		# First try to pull a numeric wavelength from the header text itself.
		match = number_pattern.search(h)
		if match:
			value = float(match.group(0))
			# Treat only reasonably large numbers as wavelengths (e.g. >= 100 nm).
			# This avoids mis-reading labels like "1", "2", "3" as wavelengths.
			if value >= 100:
				wavelengths.append(value)
				continue

		# If there's no usable number, fall back to color name or an interactive popup.
		header_key = h.strip().lower()
		cache_key = f"{file_path or ''}::{column_index}::{header_key}"
		# Only reuse within the exact same file+column+header during a single run.
		if cache_key in _HEADER_WAVELENGTH_CACHE:
			wavelengths.append(_HEADER_WAVELENGTH_CACHE[cache_key])
			continue

		# GUI popup (preferred) if tkinter is available.
		wl: float | None = None
		if simpledialog is not None and tk is not None:
			while True:
				location = f" in file '{file_path}'" if file_path else ""
				default_hint = ""
				if header_key in COLOR_WAVELENGTHS:
					default_hint = f"\nSuggested: {header_key} ({int(COLOR_WAVELENGTHS[header_key])} nm)"
				elif header_key:
					default_hint = "\nSuggested: type a color name or wavelength"
				prompt = (
					f"Column '{h}'{location} does not contain a numeric wavelength.\n"
					"Type its color name (red/green/teal/blue/pink/yellow) "
					"or a numeric wavelength in nm (e.g. 450, 525):"
					f"{default_hint}"
				)
				root = tk.Tk()
				root.withdraw()
				answer = simpledialog.askstring(
					"Assign wavelength",
					prompt,
					parent=root,
				)
				root.destroy()

				if answer is None or not answer.strip():
					# User cancelled or left blank; ask again.
					continue

				answer_clean = answer.strip().lower()
				if answer_clean in COLOR_WAVELENGTHS:
					wl = COLOR_WAVELENGTHS[answer_clean]
					break

				try:
					wl = float(answer_clean)
					break
				except ValueError:
					# Invalid input; loop back and ask again.
					continue

		# Fallback to console input if no GUI available.
		if wl is None:
			while True:
				location = f" in file '{file_path}'" if file_path else ""
				print(
					f"Column '{h}'{location} does not contain a numeric wavelength."
				)
				answer = input(
					"Enter its color name [red/green/teal/blue/pink/yellow] "
					"or a numeric wavelength in nm: "
				).strip().lower()

				if not answer:
					continue

				if answer in COLOR_WAVELENGTHS:
					wl = COLOR_WAVELENGTHS[answer]
					break

				try:
					wl = float(answer)
					break
				except ValueError:
					print(
						"Could not understand that input. Please type one of the "
						"listed colors or a number like 450 or 525."
					)

		_HEADER_WAVELENGTH_CACHE[cache_key] = wl
		wavelengths.append(wl)

	return wavelengths


def load_csv(file_path: str) -> Tuple[List[float], List[float], List[List[float]]]:
	"""Load a CSV file.

	Expected format:
	  - First row: header. First column is time, remaining columns are filters.
	  - First column values: time (float)
	  - Remaining columns values: lux (float) for each wavelength/filter.

	Returns:
	  times, wavelengths, lux_matrix

	where:
	  - times: list of time values (len = T)
	  - wavelengths: list of wavelengths (len = N)
	  - lux_matrix: list of rows, each row is list of lux values (len = T, each row len = N)
	"""

	times: List[float] = []
	lux_rows: List[List[float]] = []

	with open(file_path, "r", newline="") as f:
		reader = csv.reader(f)
		try:
			headers = next(reader)
		except StopIteration:
			raise ValueError(f"CSV file '{file_path}' is empty.")

		if len(headers) < 2:
			raise ValueError(
				f"CSV file '{file_path}' must have at least 2 columns (time + one filter)."
			)

		wavelengths = _parse_wavelengths_from_headers(headers, file_path=file_path)

		for row_index, row in enumerate(reader, start=2):
			if not row:
				continue  # skip empty lines
			if len(row) != len(headers):
				raise ValueError(
					f"Row {row_index} in '{file_path}' has {len(row)} columns, "
					f"expected {len(headers)}."
				)
			try:
				t = float(row[0])
				lux_values = [float(v) for v in row[1:]]
			except ValueError as e:
				raise ValueError(
					f"Could not parse numeric values in row {row_index} of '{file_path}': {e}"
				) from e

			times.append(t)
			lux_rows.append(lux_values)

	return times, wavelengths, lux_rows


def animate_wavelength_lux(
	file_paths: List[str],
	output_path: str | None = None,
	fps: int = 10,
) -> None:
	"""Create an animation of wavelength (x) vs lux (y) over time.

	Each CSV file becomes one line on the plot. At each time step, the frame shows
	wavelength on the x-axis and lux on the y-axis for all filters in that file.

	If output_path is provided, tries to save the animation, otherwise just shows it.
	"""

	if not file_paths:
		raise ValueError("No CSV files provided.")

	# Load all datasets
	datasets = []
	for path in file_paths:
		times, wavelengths, lux_matrix = load_csv(path)
		label = os.path.splitext(os.path.basename(path))[0]
		# Precompute wavelength sort order so plotted lines don't zig-zag.
		sort_idx = sorted(range(len(wavelengths)), key=lambda i: wavelengths[i])
		wavelengths_sorted = [wavelengths[i] for i in sort_idx]
		datasets.append(
			{
				"path": path,
				"label": label,
				"times": times,
				"wavelengths": wavelengths,
				"wavelengths_sorted": wavelengths_sorted,
				"sort_idx": sort_idx,
				"lux": lux_matrix,
			}
		)

	# --- Align time so that the brightness peaks line up across files ---
	# For each dataset, compute total lux over all wavelengths at each time
	# step, find the peak index, and then shift all series so the peaks
	# occur at the same animation frame.
	total_lux_series: List[List[float]] = []
	for ds in datasets:
		series = [sum(row) for row in ds["lux"]]
		if not series:
			raise ValueError(f"Dataset '{ds['label']}' has no data rows.")
		total_lux_series.append(series)
		peak_idx = max(range(len(series)), key=lambda i: series[i])
		ds["peak_index"] = peak_idx
		ds["peak_time"] = ds["times"][peak_idx]
		ds["peak_total_lux"] = series[peak_idx]

	# Use the first dataset as the reference peak position.
	ref_peak_idx = datasets[0]["peak_index"]  # type: ignore[index]
	offsets: List[int] = []
	for ds in datasets:
		peak_idx = ds["peak_index"]  # type: ignore[index]
		offset = peak_idx - ref_peak_idx
		offsets.append(offset)

	# Determine the range of global frame indices g for which all datasets
	# have valid data when shifted by their offsets: src = g + offset.
	g_min = max(-offset for offset in offsets)
	g_max = min(len(ds["times"]) - 1 - offset for ds, offset in zip(datasets, offsets))
	if g_max < g_min:
		raise ValueError("Cannot align datasets: no overlapping time region around peaks.")

	num_frames = g_max - g_min + 1
	# Base times come from the reference dataset, truncated to the
	# overlapping, peak-aligned region.
	ref_times = datasets[0]["times"]
	base_times = ref_times[g_min : g_min + num_frames]

	print("Peak alignment (by total lux across wavelengths):")
	for ds, offset in zip(datasets, offsets):
		print(
			f"  {ds['label']}: peak at t = {ds['peak_time']} "
			f"(index {ds['peak_index']}), frame offset {offset}"
		)

	# Determine global axis limits
	all_wavelengths = [w for ds in datasets for w in ds["wavelengths"]]
	min_wl, max_wl = min(all_wavelengths), max(all_wavelengths)

	all_lux_values: List[float] = []
	for ds in datasets:
		for row in ds["lux"]:
			all_lux_values.extend(row)

	min_lux, max_lux = min(all_lux_values), max(all_lux_values)

	fig, ax = plt.subplots()
	lines = []

	for ds in datasets:
		(line,) = ax.plot(
			[],
			[],
			marker="o",
			markersize=5,
			linewidth=2,
			alpha=0.9,
			label=ds["label"],
		)
		lines.append(line)

	ax.set_xlim(min_wl, max_wl)
	ax.set_ylim(min_lux, max_lux)
	ax.set_xlabel("Wavelength")
	ax.set_ylabel("Lux")
	ax.set_title("Wavelength vs Lux over time")
	ax.legend()
	ax.grid(True, alpha=0.25)

	time_text = ax.text(0.02, 0.95, "", transform=ax.transAxes)

	def init():
		for line in lines:
			line.set_data([], [])
		time_text.set_text("")
		return (*lines, time_text)

	def update(frame_index: int):
		# Global frame index relative to the aligned window.
		g = frame_index + g_min
		t = base_times[frame_index]
		for ds, line, offset in zip(datasets, lines, offsets):
			src_idx = g + offset
			wavelengths = ds["wavelengths_sorted"]
			lux_row = ds["lux"][src_idx]
			sort_idx = ds["sort_idx"]
			lux_values = [lux_row[i] for i in sort_idx]
			line.set_data(wavelengths, lux_values)
		time_text.set_text(f"time = {t}")
		return (*lines, time_text)

	anim = FuncAnimation(
		fig,
		update,
		frames=num_frames,
		init_func=init,
		blit=True,
		interval=1000 / fps,
		repeat=False,
	)

	if output_path:
		# Try to infer writer from extension; user must have dependencies installed.
		ext = os.path.splitext(output_path)[1].lower()
		try:
			if ext in {".gif"}:
				from matplotlib.animation import PillowWriter

				anim.save(output_path, writer=PillowWriter(fps=fps))
			else:
				# default to ffmpeg / mp4
				anim.save(output_path, fps=fps)
			print(f"Saved animation to {output_path}")
		except Exception as e:  # noqa: BLE001
			print(f"Could not save animation to {output_path}: {e}")
			print("Showing animation interactively instead.")
			plt.show()
	else:
		plt.show()


def main() -> None:
	import argparse
	from tkinter import Tk, filedialog

	parser = argparse.ArgumentParser(
		description=(
			"Animate wavelength (x) vs lux (y) over time from one or more CSV files. "
			"Each CSV contributes a line to the graph."
		)
	)
	parser.add_argument(
		"files",
		nargs="*",
		help="Paths to CSV files (each with time in column 1 and filters in remaining columns)",
	)
	parser.add_argument(
		"--output",
		"-o",
		default=None,
		help="Optional path to save the animation (e.g. animation.mp4 or animation.gif)",
	)
	parser.add_argument(
		"--fps",
		type=int,
		default=10,
		help="Frames per second for the animation (default: 10)",
	)

	args = parser.parse_args()
	file_paths = args.files

	# If no files were passed on the command line, open a file selection dialog.
	if not file_paths:
		root = Tk()
		root.withdraw()  # hide the main Tk window
		selected = filedialog.askopenfilenames(
			title="Select CSV files",
			filetypes=[("CSV files", "*.csv"), ("All files", "*.*")],
		)
		root.destroy()

		if not selected:
			print("No files selected. Exiting.")
			return

		file_paths = list(selected)

	animate_wavelength_lux(file_paths, output_path=args.output, fps=args.fps)


if __name__ == "__main__":
	main()
