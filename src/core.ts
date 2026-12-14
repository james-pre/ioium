// SPDX-License-Identifier: LGPL-3.0-or-later
/* eslint-disable @typescript-eslint/only-throw-error */

const _month = new Intl.DateTimeFormat(undefined, { month: 'short' });

// Shortcut to convert to 2-digit. Mostly used to make the line shorter.
const _2 = (v: number) => v.toString().padStart(2, '0');

/**
 * Get a human-readable string for a date that also fits into CLIs well (fixed-width)
 */
export function prettyDate(date: Date): string {
	return `${date.getFullYear()} ${_month.format(date)} ${_2(date.getDate())} ${_2(date.getHours())}:${_2(date.getMinutes())}:${_2(date.getSeconds())}.${date.getMilliseconds().toString().padStart(3, '0')}`;
}

export let _debugOutput = false;

/**
 * Enable or disable debug output.
 */
export function _setDebugOutput(enabled: boolean) {
	_debugOutput = enabled;
}

// I/O for "progressive" actions

let _start: (message: string) => void = message => console.log(message + '...');

export function start(message: string): Disposable {
	_start(message);
	return { [Symbol.dispose]: () => done(true) };
}

export let progress: (value: number, max: number, message?: any, valueText?: string) => void = (
	value,
	max,
	message,
	valueText
) => {
	console.log(
		`${valueText || value.toString().padStart(max.toString().length) + '/' + max} ${message && value < max ? `(${message})` : ''}`
	);
};
export let done: (noPrint?: boolean) => void = noPrint => {
	if (!noPrint) console.log('done.');
};

export interface ProgressIO {
	start(message: string): void;
	progress(value: number, max: number, message?: any, valueText?: string): void;
	done(noPrint?: boolean): void;
}

export function useProgress(io: ProgressIO) {
	_start = io.start.bind(io);
	progress = io.progress.bind(io);
	done = io.done.bind(io);
}

// User-facing messaging

export let debug: (...args: any[]) => void = console.debug;
export let log: (...args: any[]) => void = console.log;
export let info: (...args: any[]) => void = console.info;
export let warn: (...args: any[]) => void = console.warn;
export let error: (...args: any[]) => void = console.error;

export interface ConsoleLike {
	debug(...args: any[]): void;
	log(...args: any[]): void;
	info(...args: any[]): void;
	warn(...args: any[]): void;
	error(...args: any[]): void;
}

export function useOutput(output: ConsoleLike) {
	debug = output.debug.bind(output);
	log = output.log.bind(output);
	info = output.info.bind(output);
	warn = output.warn.bind(output);
	error = output.error.bind(output);
}

const _warned = new Set();

export function warnOnce(...args: any[]) {
	const key = args.map(String).join(' ');
	if (_warned.has(key)) return;
	_warned.add(key);
	warn(...args);
}

/**
 * This is a factory for handling errors when performing operations.
 * The handler will allow the parent scope to continue if certain errors occur,
 * rather than fatally exiting.
 */
export function someWarnings(...allowList: [RegExp, string?][]): (error: string | Error) => void {
	return (error: string | Error) => {
		error = typeof error == 'object' && 'message' in error ? error.message : error;
		for (const [pattern, message = error] of allowList) {
			if (!pattern.test(error)) continue;
			warn(message);
			return;
		}
		throw error;
	};
}

interface ZodIssueLike {
	message: string;
	path?: (PropertyKey | { key: PropertyKey })[];
}

interface ZodErrorLike {
	issues: ZodIssueLike[];
}

/** Whether `error` is a Zod error, checked the same way Zod's own `instanceof $ZodError` is. */
function isZodError(error: unknown): error is ZodErrorLike {
	return (error as { _zod?: { traits?: Set<string> } } | null)?._zod?.traits?.has('$ZodError') ?? false;
}

/** Formats an issue path the same way as Zod's `toDotPath`. */
function zodPath(path: NonNullable<ZodIssueLike['path']>): string {
	const segments: string[] = [];
	for (const entry of path) {
		const segment = typeof entry == 'object' ? entry.key : entry;
		if (typeof segment == 'number') segments.push(`[${segment}]`);
		else if (typeof segment == 'symbol') segments.push(`[${JSON.stringify(String(segment))}]`);
		else if (/[^\w$]/.test(segment)) segments.push(`[${JSON.stringify(segment)}]`);
		else {
			if (segments.length) segments.push('.');
			segments.push(segment);
		}
	}
	return segments.join('');
}

/** Formats a Zod error the same way as Zod's `prettifyError`. */
function zodErrorText(error: ZodErrorLike): string {
	const lines: string[] = [];
	const issues = [...error.issues].sort((a, b) => (a.path ?? []).length - (b.path ?? []).length);
	for (const issue of issues) {
		lines.push(`✖ ${issue.message}`);
		if (issue.path?.length) lines.push(`  → at ${zodPath(issue.path)}`);
	}
	return lines.join('\n');
}

export function errorText(error: unknown): string {
	if (isZodError(error)) return zodErrorText(error);
	if (error instanceof Error) return error.message;
	return String(error);
}

/** @hidden @internal for other APIs that take a `Console` but check `.constructor.name` */
export const constructor = { name: 'Console' };
