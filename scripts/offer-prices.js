(() => {
  const basePrice = { currency: 'EUR', amount: 19.99 };

  // Public Hotmart checkout totals observed for this offer on 2026-12-01.
  // They are estimates because Hotmart can recalculate taxes and conversion.
  const markets = {
    AD: ['EUR', 19.99],
    AL: ['USD', 24],
    AT: ['EUR', 21.99],
    BA: ['USD', 24],
    BE: ['EUR', 21.19],
    BG: ['EUR', 23.99],
    BR: ['BRL', 133.25],
    CH: ['CHF', 20],
    CY: ['EUR', 23.79],
    CZ: ['EUR', 22.39],
    DE: ['EUR', 21.39],
    DK: ['EUR', 24.99],
    EE: ['EUR', 21.79],
    ES: ['EUR', 20.79],
    FI: ['EUR', 22.69],
    FR: ['EUR', 21.09],
    GB: ['GBP', 19],
    GE: ['USD', 24],
    GR: ['EUR', 24.79],
    HR: ['EUR', 20.99],
    HU: ['EUR', 25.39],
    IE: ['EUR', 19.99],
    IS: ['USD', 24],
    IT: ['EUR', 20.79],
    LI: ['CHF', 20],
    LT: ['EUR', 20.99],
    LU: ['EUR', 20.59],
    LV: ['EUR', 24.19],
    MC: ['EUR', 19.99],
    MD: ['USD', 24],
    ME: ['EUR', 19.99],
    MK: ['USD', 24],
    MT: ['EUR', 20.99],
    NL: ['EUR', 21.79],
    NO: ['USD', 24],
    PL: ['EUR', 20.99],
    PT: ['EUR', 21.19],
    RO: ['EUR', 24.19],
    RS: ['USD', 24],
    SE: ['EUR', 21.19],
    SI: ['EUR', 20.99],
    SK: ['EUR', 24.59],
    SM: ['EUR', 19.99],
    TR: ['USD', 24],
    UA: ['USD', 24],
    VA: ['EUR', 19.99],
  };

  const regions = new Intl.DisplayNames('it-IT', { type: 'region' });
  const countries = Object.keys(markets).sort((a, b) => regions.of(a).localeCompare(regions.of(b), 'it'));
  const offers = [...document.querySelectorAll('.offer')].map(offer => ({
    inlinePrice: offer.querySelector('[data-offer-inline-price]'),
    currency: offer.querySelector('[data-offer-currency]'),
    whole: offer.querySelector('[data-offer-whole]'),
    fraction: offer.querySelector('[data-offer-fraction]'),
    country: offer.querySelector('[data-offer-country]'),
    market: offer.querySelector('[data-offer-market]'),
    note: offer.querySelector('[data-offer-price-note]'),
  }));

  function showPrice(country) {
    const market = Object.hasOwn(markets, country) ? markets[country] : null;
    const [currency, amount] = market ?? [basePrice.currency, basePrice.amount];
    const formatter = new Intl.NumberFormat('it-IT', { style: 'currency', currency });
    const parts = formatter.formatToParts(amount);
    const symbol = parts.find(part => part.type === 'currency').value;
    const whole = parts.filter(part => part.type === 'integer' || part.type === 'group').map(part => part.value).join('');
    const fraction = parts.filter(part => part.type === 'decimal' || part.type === 'fraction').map(part => part.value).join('');
    const formatted = formatter.format(amount);

    for (const offer of offers) {
      offer.inlinePrice.textContent = market ? `circa ${formatted}` : formatted;
      offer.currency.textContent = symbol;
      offer.whole.textContent = whole;
      offer.fraction.textContent = fraction;
      offer.country.value = market ? country : '';
      offer.note.textContent = market
        ? 'Totale indicativo. Importo e valuta confermati su Hotmart.'
        : 'Prezzo base in euro. Totale e valuta confermati su Hotmart.';
    }
  }

  let selectedManually = false;
  for (const offer of offers) {
    for (const country of countries) {
      offer.country.add(new Option(regions.of(country), country));
    }
    offer.market.hidden = false;
    offer.country.addEventListener('change', () => {
      selectedManually = true;
      showPrice(offer.country.value);
    });
  }

  fetch('/api/offer-country', { cache: 'no-store' })
    .then(response => response.ok ? response.json() : null)
    .then(result => {
      if (!selectedManually && typeof result?.country === 'string') showPrice(result.country);
    })
    .catch(() => {
      // The HTML already shows the base offer when geolocation is unavailable.
    });
})();
