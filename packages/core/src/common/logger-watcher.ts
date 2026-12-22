// *****************************************************************************
// Copyright (C) 2017 Ericsson and others.
//
// This program and the accompanying materials are made available under the
// terms of the Eclipse Public License v. 2.0 which is available at
// http://www.eclipse.org/legal/epl-2.0.
//
// This Source Code may also be made available under the following Secondary
// Licenses when the conditions for such availability set forth in the Eclipse
// Public License v. 2.0 are satisfied: GNU General Public License, version 2
// with the GNU Classpath Exception which is available at
// https://www.gnu.org/software/classpath/license.html.
//
// SPDX-License-Identifier: EPL-2.0 OR GPL-2.0-only WITH Classpath-exception-2.0
// *****************************************************************************

import { injectable } from 'inversify';
import { Disposable } from './disposable.js';
import { Emitter, Event } from './event.js';
import { ILoggerClient, ILogLevelChangedEvent } from './logger-protocol.js';

/**
 * Receives the log level changes of one named logger, see {@link LoggerWatcher.watchLogger}.
 */
export interface LoggerLevelListener {
    /** The backend reports a new log level for the watched logger name. */
    onLogLevelChanged(newLogLevel: number): void;
    /** The log configuration changed, so the level of any logger may have changed. */
    onLogConfigChanged(): void;
}

@injectable()
export class LoggerWatcher {

    /**
     * Listeners by logger name, so that a level change only reaches the loggers with that name
     * instead of every logger.
     */
    protected readonly loggerLevelListeners = new Map<string, Set<LoggerLevelListener>>();

    getLoggerClient(): ILoggerClient {
        return {
            onLogLevelChanged: event => {
                this.onLogLevelChangedEmitter.fire(event);
                this.loggerLevelListeners.get(event.loggerName)?.forEach(listener => this.notify(() => listener.onLogLevelChanged(event.newLogLevel)));
            },
            onLogConfigChanged: () => {
                this.onLogConfigChangedEmitter.fire();
                this.loggerLevelListeners.forEach(listeners => listeners.forEach(listener => this.notify(() => listener.onLogConfigChanged())));
            },
        };
    }

    protected notify(call: () => void): void {
        try {
            call();
        } catch (error) {
            // Every Logger depends on this watcher, so an ILogger cannot be injected here.
            // eslint-disable-next-line @theia/named-logger-check
            console.error(error);
        }
    }

    /**
     * Notifies the given listener about level changes of the logger with the given name and about config changes.
     */
    watchLogger(name: string, listener: LoggerLevelListener): Disposable {
        let listeners = this.loggerLevelListeners.get(name);
        if (!listeners) {
            listeners = new Set();
            this.loggerLevelListeners.set(name, listeners);
        }
        listeners.add(listener);
        return Disposable.create(() => {
            listeners.delete(listener);
            if (listeners.size === 0 && this.loggerLevelListeners.get(name) === listeners) {
                this.loggerLevelListeners.delete(name);
            }
        });
    }

    protected onLogLevelChangedEmitter = this.createLoggerEmitter<ILogLevelChangedEvent>();

    get onLogLevelChanged(): Event<ILogLevelChangedEvent> {
        return this.onLogLevelChangedEmitter.event;
    }

    protected onLogConfigChangedEmitter = this.createLoggerEmitter<void>();

    get onLogConfigChanged(): Event<void> {
        return this.onLogConfigChangedEmitter.event;
    }

    /**
     * Loggers register with {@link watchLogger} rather than listening to these events, so the leak check stays enabled.
     */
    protected createLoggerEmitter<T>(): Emitter<T> {
        return new Emitter<T>();
    }
}
