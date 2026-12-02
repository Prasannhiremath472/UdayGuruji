import i18n from '../i18n';
import en from '../i18n/book/en.json';
import hi from '../i18n/book/hi.json';
import mr from '../i18n/book/mr.json';

// The book's strings (~100 KB) are only needed on the book page, so they are
// added to i18next when that page loads instead of being in the main bundle.
for (const [lng, bundle] of [['en', en], ['hi', hi], ['mr', mr]]) {
  i18n.addResourceBundle(lng, 'translation', { kbook: bundle }, true, true);
}
