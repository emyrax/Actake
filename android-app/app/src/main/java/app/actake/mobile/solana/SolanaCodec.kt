package app.actake.mobile.solana

import java.io.ByteArrayOutputStream
import java.nio.ByteBuffer
import java.nio.ByteOrder

object Base58Codec {
    private const val ALPHABET = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz"
    private val INDEXES = IntArray(128) { -1 }.apply {
        for (i in ALPHABET.indices) {
            this[ALPHABET[i].code] = i
        }
    }

    fun encode(input: ByteArray): String {
        if (input.isEmpty()) return ""
        var zeros = 0
        while (zeros < input.size && input[zeros].toInt() == 0) zeros++
        val copy = input.copyOf()
        val encoded = CharArray(copy.size * 2)
        var outputStart = encoded.size
        var inputStart = zeros
        while (inputStart < copy.size) {
            encoded[--outputStart] = ALPHABET[divmod(copy, inputStart, 256, 58)]
            if (copy[inputStart].toInt() == 0) inputStart++
        }
        while (outputStart < encoded.size && encoded[outputStart] == ALPHABET[0]) outputStart++
        repeat(zeros) { encoded[--outputStart] = ALPHABET[0] }
        return String(encoded, outputStart, encoded.size - outputStart)
    }

    fun decode(input: String): ByteArray {
        if (input.isEmpty()) return ByteArray(0)
        val input58 = ByteArray(input.length)
        for (i in input.indices) {
            val c = input[i]
            val digit = if (c.code < 128) INDEXES[c.code] else -1
            require(digit >= 0) { "Invalid Base58 character '$c'" }
            input58[i] = digit.toByte()
        }
        var zeros = 0
        while (zeros < input58.size && input58[zeros].toInt() == 0) zeros++
        val decoded = ByteArray(input.length)
        var outputStart = decoded.size
        var inputStart = zeros
        while (inputStart < input58.size) {
            decoded[--outputStart] = divmod(input58, inputStart, 58, 256).toByte()
            if (input58[inputStart].toInt() == 0) inputStart++
        }
        while (outputStart < decoded.size && decoded[outputStart].toInt() == 0) outputStart++
        return decoded.copyOfRange(outputStart - zeros, decoded.size)
    }

    private fun divmod(number: ByteArray, firstDigit: Int, base: Int, divisor: Int): Int {
        var remainder = 0
        for (i in firstDigit until number.size) {
            val digit = number[i].toInt() and 0xFF
            val temp = remainder * base + digit
            number[i] = (temp / divisor).toByte()
            remainder = temp % divisor
        }
        return remainder
    }
}

/**
 * Compact, dependency-free Solana legacy transaction builder for Devnet SOL transfers
 * and Memo v2 proof attestations signed on-device via Mobile Wallet Adapter.
 */
object SolanaLegacyTxBuilder {
    private val SYSTEM_PROGRAM = Base58Codec.decode("11111111111111111111111111111111")
    private val MEMO_PROGRAM = Base58Codec.decode("MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr")

    fun buildMemoTransaction(
        feePayerPubkey: String,
        recentBlockhash: String,
        memoText: String
    ): ByteArray {
        val payerBytes = Base58Codec.decode(feePayerPubkey)
        val blockhashBytes = Base58Codec.decode(recentBlockhash)
        val memoBytes = memoText.toByteArray(Charsets.UTF_8)

        val message = ByteArrayOutputStream().apply {
            // Header: 1 required signature, 0 readonly signed, 1 readonly unsigned (Memo program)
            write(1)
            write(0)
            write(1)
            // Account keys (2): [payer, MEMO_PROGRAM]
            writeCompactU16(this, 2)
            write(payerBytes)
            write(MEMO_PROGRAM)
            // Recent blockhash
            write(blockhashBytes)
            // Instructions (1): Memo
            writeCompactU16(this, 1)
            write(1) // programIdIndex = MEMO_PROGRAM
            writeCompactU16(this, 1) // 1 signer account index
            write(0) // payer index
            writeCompactU16(this, memoBytes.size)
            write(memoBytes)
        }.toByteArray()

        return wrapUnsignedTransaction(message)
    }

    fun buildSolTransferWithMemoTransaction(
        feePayerPubkey: String,
        destinationPubkey: String,
        lamports: Long,
        recentBlockhash: String,
        memoText: String
    ): ByteArray {
        val payerBytes = Base58Codec.decode(feePayerPubkey)
        val destBytes = Base58Codec.decode(destinationPubkey)
        val blockhashBytes = Base58Codec.decode(recentBlockhash)
        val memoBytes = memoText.toByteArray(Charsets.UTF_8)

        val sameAccount = payerBytes.contentEquals(destBytes)
        val transferData = ByteBuffer.allocate(12).order(ByteOrder.LITTLE_ENDIAN).apply {
            putInt(2) // SystemInstruction::Transfer
            putLong(lamports.coerceAtLeast(1L))
        }.array()

        val message = ByteArrayOutputStream().apply {
            if (sameAccount) {
                // Keys: [payer (0), SYSTEM_PROGRAM (1), MEMO_PROGRAM (2)]
                write(1)
                write(0)
                write(2)
                writeCompactU16(this, 3)
                write(payerBytes)
                write(SYSTEM_PROGRAM)
                write(MEMO_PROGRAM)
                write(blockhashBytes)
                writeCompactU16(this, 2)
                // Ix 1: System transfer self
                write(1)
                writeCompactU16(this, 2)
                write(0)
                write(0)
                writeCompactU16(this, transferData.size)
                write(transferData)
                // Ix 2: Memo
                write(2)
                writeCompactU16(this, 1)
                write(0)
                writeCompactU16(this, memoBytes.size)
                write(memoBytes)
            } else {
                // Keys: [payer (0, writable signer), dest (1, writable), SYSTEM_PROGRAM (2), MEMO_PROGRAM (3)]
                write(1)
                write(0)
                write(2)
                writeCompactU16(this, 4)
                write(payerBytes)
                write(destBytes)
                write(SYSTEM_PROGRAM)
                write(MEMO_PROGRAM)
                write(blockhashBytes)
                writeCompactU16(this, 2)
                // Ix 1: System transfer payer -> dest
                write(2)
                writeCompactU16(this, 2)
                write(0)
                write(1)
                writeCompactU16(this, transferData.size)
                write(transferData)
                // Ix 2: Memo
                write(3)
                writeCompactU16(this, 1)
                write(0)
                writeCompactU16(this, memoBytes.size)
                write(memoBytes)
            }
        }.toByteArray()

        return wrapUnsignedTransaction(message)
    }

    private fun wrapUnsignedTransaction(messageBytes: ByteArray): ByteArray {
        return ByteArrayOutputStream().apply {
            writeCompactU16(this, 1) // 1 empty 64-byte signature slot for fee payer
            write(ByteArray(64))
            write(messageBytes)
        }.toByteArray()
    }

    private fun writeCompactU16(out: ByteArrayOutputStream, value: Int) {
        var rem = value
        while (true) {
            var elem = rem and 0x7F
            rem = rem ushr 7
            if (rem == 0) {
                out.write(elem)
                break
            } else {
                elem = elem or 0x80
                out.write(elem)
            }
        }
    }
}
