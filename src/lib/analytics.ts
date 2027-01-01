import { isSubpathDeploy } from './base'

// A production build is also served locally for tests. The script's own
// domain filter is complemented by a runtime host check in Layout.
const id = import.meta.env.PUBLIC_UMAMI_WEBSITE_ID?.trim()
export const analyticsId = import.meta.env.PROD && !isSubpathDeploy && id ? id : null
