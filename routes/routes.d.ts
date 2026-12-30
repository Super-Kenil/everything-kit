// deno-lint-ignore-file
/* eslint-disable */
// biome-ignore: needed import
import type { OneRouter } from 'one'

declare module 'one' {
  export namespace OneRouter {
    export interface __routes<T extends string = string> extends Record<string, unknown> {
      StaticRoutes:
        | `/(tabs)/favorites`
        | `/(tabs)/recent`
        | `/(tabs)/settings`
        | `/(tabs)`
        | `/`
        | `/all-tools`
        | `/contact`
        | `/favorites`
        | `/privacy`
        | `/recent`
        | `/settings`
      DynamicRoutes:
        | `/${OneRouter.SingleRoutePart<T>}`
        | `/tools/${OneRouter.SingleRoutePart<T>}`
      DynamicRouteTemplate:
        | `/[category]`
        | `/tools/[slug]`
      IsTyped: true
      RouteTypes: {
        "/[category]": RouteInfo<{ "category": string }, "/[category]">
        "/tools/[slug]": RouteInfo<{ "slug": string }, "/tools/[slug]">
      }
    }
  }
}

type RouteInfo<Params extends object, Path extends string> = {
  Params: Params
  LoaderProps: import('one').LoaderProps<Params, OneRouter.LoaderSearchParams<Path>>
}
type OneConfigAppMeta<T> = T extends { app: { meta: infer Meta extends object } }
  ? Meta
  : {}

declare module 'one' {
  interface AppMeta extends OneConfigAppMeta<typeof import("../one.config")['default']> {}
}
