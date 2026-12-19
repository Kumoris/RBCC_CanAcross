const { venueId } = require('./localMenuStore.cjs')
const { analyzeFacts, asRecipe, merchantDecision } = require('./merchantFacts.cjs')

// This directory is deliberately outside the shared recipe and recommendation indexes.
function merchantVenue(store, snapshot, criteria) {
  const checks = store.venueRequirements({},criteria)
  const dishes = snapshot.items.map(row => {
    const evidence = analyzeFacts(row.facts)
    const recipe = asRecipe(row,evidence)
    const evaluation = merchantDecision(store,recipe,criteria,evidence)
    const decision = store.atVenue(recipe,evaluation,{},criteria,checks)
    return {
      ...store.formatDishDetail(recipe,decision),
      source:'merchant', dishPriceRmb:row.priceFen/100, dishImage:row.imageRef,
      merchantFacts:row.facts, publishedAt:row.publishedAt,
    }
  })
  const count = status=>dishes.filter(d=>d.status===status).length
  const matchedDishCount = count('MATCHED'), pendingDishCount = count('NEEDS_CONFIRMATION')
  const status = matchedDishCount ? 'MATCHED' : pendingDishCount || !dishes.length ? 'NEEDS_CONFIRMATION' : 'EXCLUDED'
  const distinct = rows => [...new Map(rows.map(reason=>[reason.ruleId,reason])).values()]
  const venue = {
    venueId,nameZh:'榕记点心',nameEn:'Rong Ji Dim Sum',displayName:'榕记点心',
    cuisineZh:'广式点心',cuisineEn:'Cantonese dim sum',cuisineId:'cantonese',
    district:'',address:'',businessArea:'',openingHours:'',phones:[],photoUrls:[],coverPhoto:'',
    badges:[],signageBadges:[],certifications:{},kitchenRiskPriors:[],frontendTiers:{},
    matchedDishCount,pendingDishCount,excludedDishCount:count('EXCLUDED'),totalDishCount:dishes.length,
    status,matchedRules:[],conflicts:status==='EXCLUDED'?distinct(dishes.flatMap(d=>d.conflicts)):[],
    pendingChecks:distinct(dishes.filter(d=>d.status==='NEEDS_CONFIRMATION').flatMap(d=>d.pendingChecks)),
  }
  return {
    source:'merchant',revision:snapshot.revision, venue, dishes,
    criteria:{
      mode:criteria.mode,requiredCertifications:criteria.requiredCertifications,
      requiredVenueType:criteria.requiredVenueType,requiredChecks:criteria.requiredChecks,
      excludedTags:criteria.excludedTags,allergens:criteria.allergens.map(a=>a.key),
      allergyUncertain:criteria.allergyUncertain,
    },
  }
}
module.exports = { merchantVenue }
