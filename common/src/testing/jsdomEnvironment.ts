import BaseJSDOMEnvironment from '@jest/environment-jsdom-abstract'
import type {
  EnvironmentContext,
  JestEnvironmentConfig
} from '@jest/environment'
import * as jsdom from 'jsdom'

/**
 * jsdom without the Fetch API (`fetch`, `Response`, `Headers`, `Request`) the
 * JMAP client and the assistant rely on: they are borrowed from Node, so that the tests can
 * answer its requests with a fake JMAP server (`fakeJmapServer.ts`).
 *
 * Built on Jest's abstract environment rather than `jest-environment-jsdom`,
 * which pins jsdom 26: this one runs on the jsdom the project depends on.
 * jsdom 30 has no `ResourceLoader`, which the base class builds when
 * `testEnvironmentOptions.userAgent` is set: leave that option out.
 *
 * Default export: Jest loads test environments that way.
 */
export default class JsdomWithFetchEnvironment extends BaseJSDOMEnvironment {
  constructor(config: JestEnvironmentConfig, context: EnvironmentContext) {
    super(config, context, jsdom)
    Object.assign(this.global, { Headers, Request, Response, fetch })
  }
}
