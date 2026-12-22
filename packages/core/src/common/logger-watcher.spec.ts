// *****************************************************************************
// Copyright (C) 2026 Safi Seid-Ahmad, K2view and others.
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

import { expect } from 'chai';
import * as sinon from 'sinon';
import { Event } from './event.js';
import { LoggerLevelListener, LoggerWatcher } from './logger-watcher.js';
import { LogLevel } from './logger-protocol.js';

class RecordingListener implements LoggerLevelListener {
    readonly levels: number[] = [];
    configChanges = 0;

    onLogLevelChanged(newLogLevel: number): void {
        this.levels.push(newLogLevel);
    }

    onLogConfigChanged(): void {
        this.configChanges++;
    }
}

describe('LoggerWatcher', () => {

    let watcher: LoggerWatcher;

    beforeEach(() => {
        watcher = new LoggerWatcher();
    });

    afterEach(() => {
        sinon.restore();
    });

    it('does not report a leak when many loggers watch their names', () => {
        const warn = sinon.stub(console, 'warn');
        const listeners: RecordingListener[] = [];
        for (let i = 0; i < 300; i++) {
            const listener = new RecordingListener();
            watcher.watchLogger(`logger-${i}`, listener);
            listeners.push(listener);
        }

        const client = watcher.getLoggerClient();
        client.onLogLevelChanged({ loggerName: 'logger-7', newLogLevel: LogLevel.DEBUG });
        client.onLogConfigChanged();

        expect(warn.called).to.be.false;
        expect(listeners.filter(listener => listener.levels.length > 0)).to.deep.equal([listeners[7]]);
        expect(listeners.every(listener => listener.configChanges === 1)).to.be.true;
    });

    it('keeps the leak check enabled on its events', () => {
        expect(Event.getMaxListeners(watcher.onLogLevelChanged)).to.be.greaterThan(0);
        expect(Event.getMaxListeners(watcher.onLogConfigChanged)).to.be.greaterThan(0);
    });

    it('delivers a level change only to the listeners of that logger name', () => {
        const foo = new RecordingListener();
        const otherFoo = new RecordingListener();
        const bar = new RecordingListener();
        watcher.watchLogger('foo', foo);
        watcher.watchLogger('foo', otherFoo);
        watcher.watchLogger('bar', bar);

        watcher.getLoggerClient().onLogLevelChanged({ loggerName: 'foo', newLogLevel: LogLevel.DEBUG });

        expect(foo.levels).to.deep.equal([LogLevel.DEBUG]);
        expect(otherFoo.levels).to.deep.equal([LogLevel.DEBUG]);
        expect(bar.levels).to.be.empty;
    });

    it('delivers a config change to all listeners', () => {
        const foo = new RecordingListener();
        const bar = new RecordingListener();
        watcher.watchLogger('foo', foo);
        watcher.watchLogger('bar', bar);

        watcher.getLoggerClient().onLogConfigChanged();

        expect(foo.configChanges).to.equal(1);
        expect(bar.configChanges).to.equal(1);
    });

    it('notifies the other listeners when one of them throws', () => {
        const error = sinon.stub(console, 'error');
        const failing: LoggerLevelListener = {
            onLogLevelChanged: () => { throw new Error('level'); },
            onLogConfigChanged: () => { throw new Error('config'); }
        };
        const foo = new RecordingListener();
        watcher.watchLogger('foo', failing);
        watcher.watchLogger('foo', foo);

        const client = watcher.getLoggerClient();
        client.onLogLevelChanged({ loggerName: 'foo', newLogLevel: LogLevel.DEBUG });
        client.onLogConfigChanged();

        expect(foo.levels).to.deep.equal([LogLevel.DEBUG]);
        expect(foo.configChanges).to.equal(1);
        expect(error.callCount).to.equal(2);
    });

    it('stops delivering after the listener is disposed', () => {
        const foo = new RecordingListener();
        watcher.watchLogger('foo', foo).dispose();

        const client = watcher.getLoggerClient();
        client.onLogLevelChanged({ loggerName: 'foo', newLogLevel: LogLevel.DEBUG });
        client.onLogConfigChanged();

        expect(foo.levels).to.be.empty;
        expect(foo.configChanges).to.equal(0);
    });

    it('still fires the public events', () => {
        const levelEvents: string[] = [];
        let configEvents = 0;
        watcher.onLogLevelChanged(event => levelEvents.push(event.loggerName));
        watcher.onLogConfigChanged(() => configEvents++);

        const client = watcher.getLoggerClient();
        client.onLogLevelChanged({ loggerName: 'foo', newLogLevel: LogLevel.DEBUG });
        client.onLogConfigChanged();

        expect(levelEvents).to.deep.equal(['foo']);
        expect(configEvents).to.equal(1);
    });
});
