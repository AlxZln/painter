const routes = [
  {
    path: '/',
    component: () => import('@/pages/IndexPage.vue'),
  },
  { path: '/map', name: 'section-map', component: () => import('@/pages/SectionMapPage.vue') },
  { path: '/:catchAll(.*)*', redirect: '/' },
]

export default routes
