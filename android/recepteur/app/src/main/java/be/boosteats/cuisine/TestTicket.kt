package be.boosteats.cuisine

import android.util.Base64

/**
 * Le ticket d'essai, en octets ESC/POS (page de codes PC858), fabriqué par `lib/printing/escpos.ts` (ADR 0114 §2) à partir du
 * même faux ticket que `public/essai-impression.html`. L'application ne met rien en page : elle écrit ces octets tels quels.
 * Ce n'est qu'une constante d'essai ; les vrais tickets viendront du serveur.
 */
object TestTicket {
    private const val BASE64 = "G0AbdBMbYQEbRQEdIQFDT01NQU5ERSBEVSBTSVRFChthARtFAB0hALcgcmV0aXJlciBldCBwYXllciBhdSBjb21wdG9pcgobYQEbRQEdIQBDVUlTSU5FIC0gRVNTQUkKG2EBG0UBHSERkGxvi3NlChthARtFAB0hAE74IDAwMDAgLSBjZWNpIG4nZXN0IHBhcyB1bmUgY29tbWFuZGUKG2EAG0UAHSEALS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tChthABtFAR0hATKeIE1pdHJhaWxsZXR0ZSBwb3VsZXQggnBpY4IKG2EAG0UAHSEAICAgU2F1Y2UgYW5kYWxvdXNlLCBjcoptZSCFIGwnYWlsChthABtFAR0hASAgIFNBTlMgU0FMQURFChthABtFAB0hAAobYQAbRQEdIQExniBGcml0ZXMgdHKKcyBjcm91c3RpbGxhbnRlcyCFIHBhcnRhZ2VyChthABtFAB0hAC0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLQobYQAbRQEdIQC3IFBBWUVSIEFVIENPTVBUT0lSChthABtFAR0hETEyLDUwINUKHSEAG0UAG2EAG2QDHVZCAA=="

    fun bytes(): ByteArray = Base64.decode(BASE64, Base64.DEFAULT)
}
