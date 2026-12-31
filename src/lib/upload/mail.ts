// Members' emails. This site and its log are public, so an email is locked on the phone it is typed on.
// Only the private half of this key, which is on Harry's Mac and nowhere else, can open it: see tools/email.mjs.
import { fromBase64, toBase64 } from './vault'
export const MAIL_KEY = 'MIIBojANBgkqhkiG9w0BAQEFAAOCAY8AMIIBigKCAYEAnV6ym94GPstAHvO36SRFVoYwN+c9laoazumNbl6svTshovUKJB3gU4kZEjKm5Ye12Twr6/APWmEelJgZffOhppY08QJOwOQuxaxQkXAQ+RV3nBdR35os7UcPE0VHqKIrsj3GQqRtFf9cR1dnKIiWaCqwWF30zEjwJ3olaW4GrOdoy1aFS3ax5H0/c1+gpZwZwxicouGDWPHCqlCCAj3rNe9tKDnjdGuYgu3aZ2ny4tg6ypnNHkfbrdNjZdK5CqxAjzKs/ejGixgD7VY+bJL/CKn/egnny+6VpK+1HFMF3Qr7mXiMWOGcEBtCEQotRiQSpb4GldMHIAN2nLI/cjDJnyc0IlibNT/SDP4O4weqgfMwai+83vzaUz6/mML0NjTyU67oPxe23MrlmuWTXHdDANmnqCUloiuG6hOizAlEwEOrB7Psbmb6PahjCzfdPAGNoTT5hzdTyTX295Pa+HUBj8xvBKxNqHE7Cb2h4WuxVnHyGkL3i5FGSouVmrm+mEw7AgMBAAE='
/** What a locked email looks like: always the same length, whoever it is. */
export const SEALED = /^[A-Za-z0-9+/]{512}$/
export const isEmail = (s: string) => /^[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@,;<>".]{2,}$/.test(s) && new TextEncoder().encode(s).length <= 254
export async function seal(email: string, key = MAIL_KEY): Promise<string> {
  const k = await crypto.subtle.importKey('spki', fromBase64(key), { name: 'RSA-OAEP', hash: 'SHA-256' }, false, ['encrypt'])
  return toBase64(new Uint8Array(await crypto.subtle.encrypt({ name: 'RSA-OAEP' }, k, new TextEncoder().encode(email))))
}
