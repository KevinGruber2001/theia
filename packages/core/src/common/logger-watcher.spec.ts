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

    it('does not report a leak when many loggers listen to its events', () => {
        const warn = sinon.stub(console, 'warn');
        const levels: string[] = [];
        let configChanges = 0;
        for (let i = 0; i < 300; i++) {
            watcher.onLogLevelChanged(event => levels.push(event.loggerName));
            watcher.onLogConfigChanged(() => configChanges++);
        }

        const client = watcher.getLoggerClient();
        client.onLogLevelChanged({ loggerName: 'test', newLogLevel: 10 });
        client.onLogConfigChanged();

        expect(warn.called).to.be.false;
        expect(levels).to.have.length(300);
        expect(configChanges).to.equal(300);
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
